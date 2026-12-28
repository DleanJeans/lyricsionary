import { requireOptionalNativeModule } from 'expo';
import { shrinkCover } from './coverShrink';
import { profileFolder } from './profiles/folder';

/**
 * A book's cover picture on the phone (LYR-216): the data: URI in a text file beside the book's text, so a big
 * cover never swells the books list that the app reads whole at every start. Web: bookCover.web.ts.
 */

async function coverFile(bookId: string) {
  if (!requireOptionalNativeModule('FileSystem')) throw new Error("This build can't save book files.");
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  const folder = await profileFolder('books');
  return new File(folder, `${bookId.replace(/[^\w-]/g, '_')}.cover.txt`);
}

/** Saves the cover, at most 600 px wide (LYR-309), and returns what was saved */
export async function saveBookCover(bookId: string, cover: string): Promise<string> {
  const file = await coverFile(bookId);
  // One that can't be resized is kept as it is
  const kept = await shrinkCover(cover).catch(() => cover);
  if (!file.exists) file.create();
  file.write(kept);
  return kept;
}

export async function loadBookCover(bookId: string): Promise<string | null> {
  const file = await coverFile(bookId);
  return file.exists ? await file.text() : null;
}

export async function deleteBookCover(bookId: string): Promise<void> {
  const file = await coverFile(bookId);
  if (file.exists) file.delete();
}
