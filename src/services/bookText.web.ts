import type { BookText } from '../types';
import { resplitBookText } from '../utils/books/sentences';

/**
 * A book's text on web (Books mode, LYR-187), in its own IndexedDB database. Not in the app's key-value store
 * (webAsyncStorage), which reads everything into memory at start: a novel is about 0.3 to 1 MB of text.
 */

const DB_NAME = 'lyricsionary-books';
const STORE = 'texts';
let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const request = work(db.transaction(STORE, mode).objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  );
}

export async function saveBookText(text: BookText): Promise<void> {
  await run('readwrite', (store) => store.put(JSON.stringify(text), text.bookId));
}

export async function loadBookText(bookId: string): Promise<BookText | null> {
  const json = await run<string | undefined>('readonly', (store) => store.get(bookId));
  return json ? resplitBookText(JSON.parse(json) as BookText) : null;
}

export async function deleteBookText(bookId: string): Promise<void> {
  await run('readwrite', (store) => store.delete(bookId));
}

// The books' ranked words (services/bookCounts), beside the texts under a key no book has
const COUNTS_KEY = '__word-counts';

export async function saveBookCounts(json: string): Promise<void> {
  await run('readwrite', (store) => store.put(json, COUNTS_KEY));
}

export async function loadBookCounts(): Promise<string | null> {
  return (await run<string | undefined>('readonly', (store) => store.get(COUNTS_KEY))) ?? null;
}

/** Asks for an EPUB file and returns its bytes and name, or null when nothing was picked */
export function pickBookFile(): Promise<{ name: string; data: Uint8Array } | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.epub,application/epub+zip';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.arrayBuffer().then((buffer) => resolve({ name: file.name, data: new Uint8Array(buffer) }), reject);
    };
    // Closing the dialog without a file
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}
