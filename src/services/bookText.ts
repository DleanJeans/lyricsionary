import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import type { BookText } from '../types';
import { modalsClosed } from '../utils/modalClose';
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

/** A picked EPUB that can be read again: on Android its content URI, which the picker keeps access to (LYR-359) */
export type PickedBookFile = { name: string; data: Uint8Array; ref?: BookFileRef };
export type BookFileRef = string;

/** Each book's file, on this device only: a map of book id to content URI */
const FILES_KEY = '@lyricsionary_book_files';

async function readRefs(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(FILES_KEY)) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

export async function saveBookFileRef(bookId: string, ref: BookFileRef): Promise<void> {
  await AsyncStorage.setItem(FILES_KEY, JSON.stringify({ ...(await readRefs()), [bookId]: ref }));
}

export async function loadBookFileRef(bookId: string): Promise<BookFileRef | null> {
  return (await readRefs())[bookId] ?? null;
}

export async function deleteBookFileRef(bookId: string): Promise<void> {
  const { [bookId]: gone, ...rest } = await readRefs();
  if (gone !== undefined) await AsyncStorage.setItem(FILES_KEY, JSON.stringify(rest));
}

/** Android keeps access to a picked file, so reading it asks nothing */
export async function canReadQuietly(_ref: BookFileRef): Promise<boolean> {
  return true;
}

/** The bytes of a file picked before; throws when it was moved or deleted */
export async function readBookFile(ref: BookFileRef): Promise<Uint8Array> {
  const { File } = fileSystem();
  return new File(ref).bytes();
}

/** Asks for an EPUB file and returns its bytes and name, or null when nothing was picked */
export async function pickBookFile(): Promise<PickedBookFile | null> {
  const { File } = fileSystem();
  // Asked for while a menu is still closing, iOS never shows it, and no picker opens again (LYR-528)
  await modalsClosed();
  try {
    const picked = await File.pickFileAsync(undefined, 'application/epub+zip');
    const file = Array.isArray(picked) ? picked[0] : picked;
    return file ? { name: file.name, data: await file.bytes(), ref: file.uri } : null;
  } catch (e) {
    if (e instanceof Error && /cancel/i.test(e.message)) return null;
    throw e;
  }
}

// A copy of an EPUB kept until it's uploaded to the Drive folder (LYR-484), so an upload can be tried again later
function uploadFile(bookId: string) {
  const { Directory, File, Paths } = fileSystem();
  const folder = new Directory(Paths.document, 'uploads');
  if (!folder.exists) folder.create();
  return new File(folder, `${bookId.replace(/[^\w-]/g, '_')}.epub`);
}

export async function saveUploadCopy(bookId: string, data: Uint8Array): Promise<void> {
  const file = uploadFile(bookId);
  if (!file.exists) file.create();
  file.write(data);
}

export async function loadUploadCopy(bookId: string): Promise<Uint8Array | null> {
  const file = uploadFile(bookId);
  return file.exists ? file.bytes() : null;
}

export async function deleteUploadCopy(bookId: string): Promise<void> {
  const file = uploadFile(bookId);
  if (file.exists) file.delete();
}
