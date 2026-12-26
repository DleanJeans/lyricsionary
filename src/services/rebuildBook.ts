import { useBooks } from '../store/useBooks';
import { useStore } from '../store/useStore';
import { loadBookText } from './bookText';
import { moveChapterPlaces } from './chapterPlaces';
import type { ParsedBook } from '../utils/books/epub';
import { titleKey } from '../utils/books/adopt';
import { sharedText } from '../utils/books/remap';
import type { Book } from '../types';

/**
 * An EPUB imported again that is already a book (LYR-227): its text is rebuilt with today's import (chapters from
 * the table of contents), and the reading place and every word context saved from it move to the same sentence.
 * Reimport in a book's menu (LYR-227) does the same with any file picked, which then counts as the book's file.
 * Returns whether the text changed.
 */
export async function rebuildBook(
  bookId: string,
  parsed: ParsedBook,
  fileHash?: string,
  onProgress?: (part: number) => void,
): Promise<boolean> {
  const textAt = () => useBooks.getState().books.find((b) => b.id === bookId)?.textAt;
  const oldTextAt = textAt();
  const remap = await useBooks.getState().rebuildBookText(bookId, parsed, fileHash);
  if (!remap) return false;
  await moveChapterPlaces(bookId, oldTextAt, textAt(), remap);
  const here = (word: { contexts?: { bookId?: string; bookAt?: unknown }[] }) => !!word.contexts?.some((c) => c.bookId === bookId && c.bookAt);
  const ids = useStore.getState().words.filter(here).map((w) => w.id);
  for (const [i, id] of ids.entries()) {
    onProgress?.(i / ids.length);
    // Read again each time: another book's reimport may have just moved this word's other contexts (LYR-361)
    const { words, updateWordEntry } = useStore.getState();
    const word = words.find((w) => w.id === id);
    if (!word?.contexts) continue;
    const contexts = word.contexts.map((c) => (c.bookId === bookId && c.bookAt ? { ...c, bookAt: remap(c.bookAt) } : c));
    await updateWordEntry(word.id, { contexts });
  }
  return true;
}

/**
 * The listed book an imported file is (LYR-405): the same bytes, or another file of it, with the same title and at
 * least half its text the same. A book that isn't on this device can only be told by its bytes.
 */
export async function alreadyImported(books: Book[], parsed: ParsedBook, fileHash: string): Promise<Book | undefined> {
  const same = books.find((b) => b.fileHash === fileHash);
  if (same) return same;
  for (const book of books) {
    if (book.notHere || !titleKey(parsed.title) || titleKey(book.title) !== titleKey(parsed.title)) continue;
    const text = await loadBookText(book.id).catch(() => null);
    if (text && sharedText(text.chapters, parsed.chapters) >= 0.5) return book;
  }
  return undefined;
}
