import { useBooks } from '../store/useBooks';
import type { Book } from '../types';
import { chapterTexts, type ChapterText } from '../utils/bookFrequency';
import { countWordOccurrences, precountSongWords, type WordFrequency } from '../utils/wordFrequency';
import { loadBookCounts, loadBookText, saveBookCounts } from './bookText';

/**
 * The words of the books on this device, ranked for Book mode's Words › Top › Seen (LYR-313). Counting
 * reads every book, so the list is saved to disk and rebuilt only when a book is added, rebuilt, downloaded
 * or removed. Ignored words stay in it: they're filtered out when it's shown.
 */

// Raise when the way words are counted changes, so saved lists are counted again
const COUNTS_VERSION = 1;

/** Changes only when a book's words can: not as its reading place moves */
export const bookCountsKey = (books: Book[]) =>
  [COUNTS_VERSION, ...books.filter((b) => !b.notHere).map((b) => `${b.id}:${b.textAt ?? 0}:${b.languages.join(',')}`).sort()].join('|');

let counted: { key: string; list: WordFrequency[] } | null = null;
// One build at a time, each after the one before
let queue: Promise<void> = Promise.resolve();

/** The last list read or counted, which may be of the books before the latest change */
export const latestBookCounts = (): WordFrequency[] | null => counted?.list ?? null;

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function update(): Promise<void> {
  await useBooks.getState().loadBooks();
  const books = useBooks.getState().books;
  const key = bookCountsKey(books);
  if (counted?.key === key) return;
  const saved = await loadBookCounts().catch(() => null);
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as { key: string; list: WordFrequency[] };
      // An outdated list still shows while the new one is counted
      counted ??= parsed;
      if (parsed.key === key) {
        counted = parsed;
        return;
      }
    } catch {
      // Unreadable: count again
    }
  }
  const chapters: ChapterText[] = [];
  let complete = true;
  for (const book of books.filter((b) => !b.notHere)) {
    try {
      const text = await loadBookText(book.id);
      chapters.push(...chapterTexts(book.languages, text?.chapters ?? []));
    } catch (e) {
      complete = false;
      console.warn('Reading a book to count its words failed', e);
    }
  }
  // A chapter at a time, so the screen keeps answering taps
  for (const chapter of chapters) {
    precountSongWords([chapter]);
    await nextFrame();
  }
  counted = { key, list: countWordOccurrences(chapters) };
  // With a book unread, not saved: the next start tries it again
  if (complete) await saveBookCounts(JSON.stringify(counted)).catch((e) => console.warn('Saving the book word list failed', e));
}

/** Gets the list up to date with the books: from memory, from disk, or by counting them */
export function ensureBookCounts(): Promise<void> {
  queue = queue.then(update).catch((e) => console.warn('Counting book words failed', e));
  return queue;
}

/** Recounts in the background after a book is added, rebuilt, downloaded or removed; returns how to stop */
export function keepBookCountsFresh(delay = 3000): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = '';
  const check = () => {
    const { books, loaded } = useBooks.getState();
    if (!loaded) return;
    const key = bookCountsKey(books);
    if (key === last) return;
    last = key;
    clearTimeout(timer);
    timer = setTimeout(() => void ensureBookCounts(), delay);
  };
  check();
  const unsubscribe = useBooks.subscribe(check);
  return () => {
    unsubscribe();
    clearTimeout(timer);
  };
}
