import { useBooks } from '../store/useBooks';
import { useStore, WORDS_KEY } from '../store/useStore';
import { loadBookText } from './bookText';
import { persist } from './storageWrites';
import { moveToBook, hasTitle, orphanedBooks, sentenceFinder } from '../utils/books/adopt';
import { foldBookLineCopies } from '../utils/savedLine';
import type { Book, BookPlace, WordContext } from '../types';

interface Options {
  /** The book just imported or reimported: missing books' words come to it */
  imported?: string;
  /** Every device lists the same books (not signed in, or books are kept in Drive), so a missing book is really gone */
  booksShared?: boolean;
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Moves words saved from a book that is no longer listed to the listed book with the same title that holds their
 * sentences (LYR-405), then folds saved copies of a book's sentence into it (LYR-408). Runs after an import or reimport, at start, and after cloud sync brings words or books.
 */
export function adoptOrphanedContexts(options: Options = {}): Promise<void> {
  const next = queue.then(() => adopt(options)).catch((e) => console.warn('Moving words to the reimported book failed', e));
  queue = next;
  return next;
}

async function adopt({ imported, booksShared }: Options): Promise<void> {
  await useBooks.getState().loadBooks();
  const { books } = useBooks.getState();
  const orphans = orphanedBooks(useStore.getState().words, books);
  for (const [from, orphan] of orphans) {
    const words = useStore.getState().words;
    let best: { book: Book; find: (context: WordContext) => BookPlace | null; found: number } | null = null;
    for (const book of books) {
      if (book.notHere || (imported && book.id !== imported) || !hasTitle(book, (key) => orphan.titles.has(key))) continue;
      // Without that certainty the missing book may be another device's own copy (LYR-405): a book in Drive is
      // listed everywhere, and otherwise only the smaller set of words joins the bigger one
      const sure = (imported && booksShared) || !!book.driveAt;
      if (!sure && orphan.wordIds.size > words.filter((w) => w.contexts?.some((c) => c.bookId === book.id)).length) continue;
      const text = await loadBookText(book.id).catch(() => null);
      if (!text) continue;
      const find = sentenceFinder(text.chapters);
      const found = orphan.contexts.filter((c) => find(c)).length;
      // Most of the sentences have to be in it: the same title can be another edition or a translation
      if (!found || found * 2 < orphan.contexts.length) continue;
      if (!best || found > best.found || (found === best.found && book.importedAt > best.book.importedAt)) best = { book, find, found };
    }
    if (!best) continue;
    // Read again: an answer may have come while the text loaded
    const now = useStore.getState().words;
    const moved = moveToBook(now, from, best.book, best.find, !imported);
    if (moved.every((w, i) => w === now[i])) continue;
    useStore.setState({ words: moved });
    await persist(WORDS_KEY, () => JSON.stringify(useStore.getState().words));
  }
  // Copies of a book's sentence that Look up saved without their book (LYR-408), after any move above
  const words = useStore.getState().words;
  const folded = foldBookLineCopies(words);
  if (folded.every((w, i) => w === words[i])) return;
  useStore.setState({ words: folded });
  await persist(WORDS_KEY, () => JSON.stringify(useStore.getState().words));
}
