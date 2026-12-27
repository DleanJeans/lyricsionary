import AsyncStorage from '@react-native-async-storage/async-storage';
import { v4 as uuidv4 } from 'uuid';
import { create } from 'zustand';
import { noteLoaded, noteLoadFailed, persist } from '../services/storageWrites';
import { forgetSynced } from '../services/sync/wiped';
import { followOpenedLanguage } from '../utils/openedLanguage';
import { deleteBookFileRef, deleteBookText, loadBookText, saveBookText } from '../services/bookText';
import { deleteBookCover, saveBookCover } from '../services/bookCover';
import { forgetBookCover, rememberBookCover } from '../hooks/useBookCover';
import type { AppMode, Book, BookPlace } from '../types';
import { chapterList, hasNewerText, placeRemapper, sharedText, textFields } from '../utils/books/remap';
import { PARSER_VERSION } from '../utils/books/epub';
import { isSnippetBookId } from '../utils/snippets/ids';
import { countBookWords, type ParsedBook } from '../utils/books/epub';
import { linkBooks, unlinkBook } from '../utils/books/versions';

/**
 * Books mode (LYR-187): the books and which half of the app shows. Kept apart from useStore so the songs and
 * words, read by nearly every screen, aren't drawn again when a book's reading position moves. A book's text is
 * stored apart again (services/bookText), loaded only when the book is opened.
 */

export const BOOKS_KEY = '@lyricsionary_books';
export const APP_MODE_KEY = '@lyricsionary_app_mode';

interface BooksState {
  books: Book[];
  appMode: AppMode;
  currentBookId: string | null;
  loaded: boolean;
  loadBooks: () => Promise<void>;
  setAppMode: (mode: AppMode) => void;
  /** Saves an imported book and its text, and returns the new book */
  addBook: (parsed: ParsedBook, details: { title: string; author?: string; languages: string[]; fileHash: string; driveFileId?: string }) => Promise<Book>;
  /**
   * Rebuilds a book's text from its file imported again (LYR-227), keeping the book: its reading place moves to
   * the same paragraph in the new chapters. Returns how to move other places in it (word contexts), or null when
   * the text came out the same. A file picked with Reimport (fileHash) becomes the book's file, even when it differs
   */
  rebuildBookText: (id: string, parsed: ParsedBook, fileHash?: string) => Promise<((place: BookPlace) => BookPlace) | null>;
  /** Changes a book, as a change that syncs to the other devices (its updatedAt moves) */
  updateBook: (id: string, updates: Partial<Omit<Book, 'id'>>) => void;
  /** Changes a book without counting as an edit: what was saved to Drive, whether its text is here (LYR-219) */
  patchBook: (id: string, updates: Partial<Omit<Book, 'id'>>) => void;
  /** Takes books changed or deleted on another device (cloud sync, LYR-219); a new one is listed without its text */
  applyRemoteBooks: (changes: { id: string; book: Book | null }[]) => Promise<void>;
  /** Deletes a book's text and cover here but keeps it listed, to download again from Drive (LYR-219) */
  removeFromDevice: (id: string) => Promise<void>;
  /** Replaces a book's cover with a picture (a data: URI), without touching the rest of the book */
  setCover: (id: string, cover: string) => Promise<void>;
  deleteBook: (id: string) => Promise<void>;
  openBook: (id: string) => void;
  /** The Read tab shows this snippet (LYR-488), kept only while the app runs */
  showSnippet: (bookId: string) => void;
  setPosition: (id: string, position: BookPlace) => void;
  /** Links two books as versions of each other (LYR-217); a book already linked brings its other versions */
  linkVersions: (aId: string, bId: string) => void;
  /** Takes a book out of its versions */
  unlinkVersion: (id: string) => void;
}

let loading: Promise<void> | null = null;

const saveBooks = (books: Book[]) => persist(BOOKS_KEY, () => JSON.stringify(books)).catch((e) => console.warn('Saving books failed', e));

export const useBooks = create<BooksState>((set, get) => ({
  books: [],
  appMode: 'songs',
  currentBookId: null,
  loaded: false,

  // Once: cloud sync can ask before the app's start does, and a second read could drop books a sync just added.
  // A read that fails is tried again the next time
  loadBooks: () => (loading ??= (async () => {
    const [booksJson, mode] = await Promise.all([AsyncStorage.getItem(BOOKS_KEY), AsyncStorage.getItem(APP_MODE_KEY)]);
    if (booksJson === null) await forgetSynced('book');
    let books: Book[] = [];
    try {
      books = booksJson ? (JSON.parse(booksJson) as Book[]) : [];
      noteLoaded(BOOKS_KEY);
    } catch (e) {
      console.error('Failed to load books', e);
      noteLoadFailed(BOOKS_KEY);
    }
    const latest = [...books].sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0];
    set({ books, appMode: mode === 'books' ? 'books' : 'songs', currentBookId: latest?.id ?? null, loaded: true });
  })().catch((e) => {
    loading = null;
    noteLoadFailed(BOOKS_KEY);
    throw e;
  })),

  setAppMode: (mode) => {
    if (get().appMode === mode) return;
    set({ appMode: mode });
    persist(APP_MODE_KEY, mode).catch(() => {});
  },

  addBook: async (parsed, details) => {
    const id = uuidv4();
    const now = Date.now();
    const book: Book = {
      id,
      title: details.title.trim() || parsed.title,
      author: details.author?.trim() || undefined,
      languages: details.languages,
      format: 'epub',
      fileHash: details.fileHash,
      parser: PARSER_VERSION,
      ...(details.driveFileId ? { driveFileId: details.driveFileId } : {}),
      chapters: chapterList(parsed.chapters),
      wordCount: countBookWords(parsed.chapters).words,
      importedAt: now,
      updatedAt: now,
      position: { chapter: 0, paragraph: 0 },
    };
    await saveBookText({ bookId: id, chapters: parsed.chapters });
    // A cover that can't be saved just leaves the book without one
    if (parsed.cover) book.hasCover = await saveBookCover(id, parsed.cover).then(() => true, () => false);
    const books = [book, ...get().books];
    set({ books });
    await saveBooks(books);
    return book;
  },

  rebuildBookText: async (id, parsed, fileHash) => {
    const book = get().books.find((b) => b.id === id);
    if (!book) return null;
    const newFile = fileHash && fileHash !== book.fileHash ? { fileHash } : {};
    const old = book.notHere ? null : await loadBookText(id).catch(() => null);
    if (old && JSON.stringify(old.chapters) === JSON.stringify(parsed.chapters)) {
      if (newFile.fileHash) get().updateBook(id, newFile);
      if (book.parser !== PARSER_VERSION) get().patchBook(id, { parser: PARSER_VERSION });
      return null;
    }
    // Another file picked by mistake (say, the book's translation) would scatter its place and contexts
    if (old && newFile.fileHash && sharedText(old.chapters, parsed.chapters) < 0.2) {
      throw new Error(`This EPUB doesn't look like ${book.title}: hardly any of its text matches, so the book was left as it was.`);
    }
    const remap = placeRemapper(old?.chapters ?? book.chapters, parsed.chapters);
    // Deleted while this ran (a reimport goes on in the background, LYR-361)
    if (!get().books.some((b) => b.id === id)) return null;
    await saveBookText({ bookId: id, chapters: parsed.chapters });
    // The place as it is now: it may have moved while the old text was read
    const position = remap(get().books.find((b) => b.id === id)?.position ?? book.position);
    // The rest of the book stays: its title, author, languages, cover and the versions it's linked with
    get().updateBook(id, {
      ...newFile,
      chapters: chapterList(parsed.chapters),
      wordCount: countBookWords(parsed.chapters).words,
      position: { chapter: position.chapter, paragraph: position.paragraph },
      // Drive gets the new text, and other devices download it again
      textAt: Date.now(),
      parser: PARSER_VERSION,
      notHere: false,
    });
    return remap;
  },

  updateBook: (id, updates) => get().patchBook(id, { ...updates, updatedAt: Date.now() }),

  patchBook: (id, updates) => {
    if (!get().books.some((b) => b.id === id)) return;
    const books = get().books.map((b) => (b.id === id ? { ...b, ...updates } : b));
    set({ books });
    void saveBooks(books);
  },

  applyRemoteBooks: async (changes) => {
    const byId = new Map(get().books.map((b) => [b.id, b]));
    const gone: string[] = [];
    for (const { id, book } of changes) {
      const mine = byId.get(id);
      if (!book) {
        if (mine) gone.push(id);
        byId.delete(id);
        continue;
      }
      // What's only about this device stays: whether the text is here, and an old book's cover kept in its record.
      // A book whose chapters were rebuilt on another device (LYR-227) downloads its new text again
      const rebuilt = !!mine && hasNewerText(book, mine);
      // Reimported here while the sync ran: the record is of the text before that (LYR-442)
      const keepText = mine && hasNewerText(mine, book) ? textFields(mine) : {};
      byId.set(id, mine ? { ...book, ...keepText, notHere: mine.notHere || rebuilt, ...(mine.cover ? { cover: mine.cover } : {}) } : { ...book, notHere: true });
    }
    const books = [...byId.values()];
    const currentBookId = get().currentBookId;
    const keep = !!currentBookId && (byId.has(currentBookId) || isSnippetBookId(currentBookId));
    set({ books, currentBookId: keep ? currentBookId : books[0]?.id ?? null });
    await saveBooks(books);
    for (const id of gone) {
      await deleteBookFileRef(id).catch(() => {});
      await deleteBookText(id).catch(() => {});
      await deleteBookCover(id).catch(() => {});
      forgetBookCover(id);
    }
  },

  removeFromDevice: async (id) => {
    get().patchBook(id, { notHere: true });
    await deleteBookText(id).catch(() => {});
    await deleteBookCover(id).catch(() => {});
    forgetBookCover(id);
  },

  setCover: async (id, cover) => {
    rememberBookCover(id, await saveBookCover(id, cover));
    get().updateBook(id, { cover: undefined, hasCover: true, coverAt: Date.now() });
  },

  deleteBook: async (id) => {
    const books = unlinkBook(get().books, id).filter((b) => b.id !== id);
    set({ books, currentBookId: get().currentBookId === id ? books[0]?.id ?? null : get().currentBookId });
    await saveBooks(books);
    await deleteBookFileRef(id).catch(() => {});
    await deleteBookText(id).catch(() => {});
    await deleteBookCover(id).catch(() => {});
    forgetBookCover(id);
  },

  openBook: (id) => {
    const now = Date.now();
    const books = get().books.map((b) => (b.id === id ? { ...b, lastOpenedAt: now, openCount: (b.openCount ?? 0) + 1 } : b));
    set({ books, currentBookId: id });
    void saveBooks(books);
    const book = books.find((b) => b.id === id);
    if (book) void followOpenedLanguage('books', id, book.languages[0]);
  },

  showSnippet: (bookId) => set({ currentBookId: bookId }),

  setPosition: (id, position) => {
    const book = get().books.find((b) => b.id === id);
    if (!book || (book.position.chapter === position.chapter && book.position.paragraph === position.paragraph)) return;
    get().updateBook(id, { position: { chapter: position.chapter, paragraph: position.paragraph } });
  },

  linkVersions: (aId, bId) => {
    const books = linkBooks(get().books, aId, bId, uuidv4);
    set({ books });
    void saveBooks(books);
  },

  unlinkVersion: (id) => {
    const books = unlinkBook(get().books, id);
    set({ books });
    void saveBooks(books);
  },
}));

/** What a word's context shows of its book: the reading place moving doesn't change it */
export type BookLabel = Pick<Book, 'id' | 'title' | 'author' | 'chapters'>;
let lastLabels: { books: Book[]; labels: BookLabel[] } | null = null;

/**
 * The books' titles, authors and chapters, the same list while those stay the same (LYR-303): Word Details
 * reads these, so the reader saving its place doesn't draw it again
 */
export function bookLabels(books: Book[]): BookLabel[] {
  if (lastLabels?.books === books) return lastLabels.labels;
  const labels = books.map(({ id, title, author, chapters }) => ({ id, title, author, chapters }));
  const prev = lastLabels?.labels;
  const same = !!prev && prev.length === labels.length && labels.every((l, i) => l.id === prev[i].id && l.title === prev[i].title && l.author === prev[i].author && l.chapters === prev[i].chapters);
  lastLabels = { books, labels: same ? prev : labels };
  return lastLabels.labels;
}

/** How far into a book a place is, 0 to 1, by paragraphs */
export function bookProgress(book: Pick<Book, 'chapters' | 'position'>): number {
  const total = book.chapters.reduce((sum, c) => sum + c.paragraphs, 0);
  if (!total) return 0;
  const before = book.chapters.slice(0, book.position.chapter).reduce((sum, c) => sum + c.paragraphs, 0);
  return Math.min(1, (before + book.position.paragraph) / total);
}
