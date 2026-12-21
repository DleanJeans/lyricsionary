import { requireOptionalNativeModule } from 'expo';

/**
 * A book's cover picture on the phone (LYR-216): the data: URI in a text file beside the book's text, so a big
 * cover never swells the books list that the app reads whole at every start. Web: bookCover.web.ts.
 */

function coverFile(bookId: string) {
  if (!requireOptionalNativeModule('FileSystem')) throw new Error("This build can't save book files.");
  const { Directory, File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const folder = new Directory(Paths.document, 'books');
  if (!folder.exists) folder.create();
  return new File(folder, `${bookId.replace(/[^\w-]/g, '_')}.cover.txt`);
}

export async function saveBookCover(bookId: string, cover: string): Promise<void> {
  const file = coverFile(bookId);
  if (!file.exists) file.create();
  file.write(cover);
}

export async function loadBookCover(bookId: string): Promise<string | null> {
  const file = coverFile(bookId);
  return file.exists ? await file.text() : null;
}

export async function deleteBookCover(bookId: string): Promise<void> {
  const file = coverFile(bookId);
  if (file.exists) file.delete();
}
