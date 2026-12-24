/** A book's cover picture on web (LYR-216), as a data: URI in its own IndexedDB database, apart from the books list. */

import { shrinkCover } from './coverShrink';
import { createWebStore } from './webStore';

const store = createWebStore('lyricsionary-book-covers', 'covers');

/** Saves the cover, at most 600 px wide (LYR-309), and returns what was saved */
export async function saveBookCover(bookId: string, cover: string): Promise<string> {
  // One that can't be resized is kept as it is
  const kept = await shrinkCover(cover).catch(() => cover);
  await store.put(bookId, kept);
  return kept;
}

export async function loadBookCover(bookId: string): Promise<string | null> {
  return store.get(bookId);
}

export async function deleteBookCover(bookId: string): Promise<void> {
  await store.remove(bookId);
}
