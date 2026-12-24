import { useBooks } from '../store/useBooks';
import { useStore } from '../store/useStore';
import { moveChapterPlaces } from './chapterPlaces';
import type { ParsedBook } from '../utils/books/epub';

/**
 * An EPUB imported again that is already a book (LYR-227): its text is rebuilt with today's import (chapters from
 * the table of contents), and the reading place and every word context saved from it move to the same sentence.
 * Reimport in a book's menu (LYR-227) does the same with any file picked, which then counts as the book's file.
 * Returns whether the text changed.
 */
export async function rebuildBook(bookId: string, parsed: ParsedBook, fileHash?: string): Promise<boolean> {
  const textAt = () => useBooks.getState().books.find((b) => b.id === bookId)?.textAt;
  const oldTextAt = textAt();
  const remap = await useBooks.getState().rebuildBookText(bookId, parsed, fileHash);
  if (!remap) return false;
  await moveChapterPlaces(bookId, oldTextAt, textAt(), remap);
  const { words, updateWordEntry } = useStore.getState();
  for (const word of words) {
    if (!word.contexts?.some((c) => c.bookId === bookId && c.bookAt)) continue;
    const contexts = word.contexts.map((c) => (c.bookId === bookId && c.bookAt ? { ...c, bookAt: remap(c.bookAt) } : c));
    await updateWordEntry(word.id, { contexts });
  }
  return true;
}
