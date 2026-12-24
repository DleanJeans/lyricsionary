import { requireOptionalNativeModule } from 'expo';
import type { BookText } from '../types';
import { resplitBookText } from '../utils/books/sentences';

/**
 * A book's text on the phone (Books mode, LYR-187): one JSON file per book in the app's documents folder. Kept
 * out of AsyncStorage, which the app reads whole at every start, since a novel is about 0.3 to 1 MB of text.
 * Web keeps it in IndexedDB (bookText.web.ts).
 */

function fileSystem(): typeof import('expo-file-system') {
  if (!requireOptionalNativeModule('FileSystem')) throw new Error("This build can't save book files.");
  return require('expo-file-system');
}

function bookFile(bookId: string) {
  const { Directory, File, Paths } = fileSystem();
  const folder = new Directory(Paths.document, 'books');
  if (!folder.exists) folder.create();
  return new File(folder, `${bookId.replace(/[^\w-]/g, '_')}.json`);
}

export async function saveBookText(text: BookText): Promise<void> {
  const file = bookFile(text.bookId);
  if (!file.exists) file.create();
  file.write(JSON.stringify(text));
}

export async function loadBookText(bookId: string): Promise<BookText | null> {
  const file = bookFile(bookId);
  if (!file.exists) return null;
  return resplitBookText(JSON.parse(await file.text()) as BookText);
}

export async function deleteBookText(bookId: string): Promise<void> {
  const file = bookFile(bookId);
  if (file.exists) file.delete();
}

// The books' ranked words (services/bookCounts), beside the texts under a name no book has
export async function saveBookCounts(json: string): Promise<void> {
  const file = bookFile('word-counts');
  if (!file.exists) file.create();
  file.write(json);
}

export async function loadBookCounts(): Promise<string | null> {
  const file = bookFile('word-counts');
  return file.exists ? file.text() : null;
}

/** Asks for an EPUB file and returns its bytes and name, or null when nothing was picked */
export async function pickBookFile(): Promise<{ name: string; data: Uint8Array } | null> {
  const { File } = fileSystem();
  try {
    const picked = await File.pickFileAsync(undefined, 'application/epub+zip');
    const file = Array.isArray(picked) ? picked[0] : picked;
    return file ? { name: file.name, data: await file.bytes() } : null;
  } catch (e) {
    if (e instanceof Error && /cancel/i.test(e.message)) return null;
    throw e;
  }
}
