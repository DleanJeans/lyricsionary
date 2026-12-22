import { useBooks } from '../store/useBooks';
import { useStore } from '../store/useStore';
import type { ParsedBook } from '../utils/books/epub';

/**
 * An EPUB imported again that is already a book (LYR-227): its text is rebuilt with today's import (chapters from
 * the table of contents), and the reading place and every word context saved from it move to the same sentence.
 * Returns whether anything changed.
 */
export async function rebuildBook(bookId: string, parsed: ParsedBook): Promise<boolean> {
  const remap = await useBooks.getState().rebuildBookText(bookId, parsed);
  if (!remap) return false;
  const { words, updateWordEntry } = useStore.getState();
  for (const word of words) {
    if (!word.contexts?.some((c) => c.bookId === bookId && c.bookAt)) continue;
    const contexts = word.contexts.map((c) => (c.bookId === bookId && c.bookAt ? { ...c, bookAt: remap(c.bookAt) } : c));
    await updateWordEntry(word.id, { contexts });
  }
  return true;
}
