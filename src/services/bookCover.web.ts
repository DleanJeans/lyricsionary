/** A book's cover picture on web (LYR-216), as a data: URI in its own IndexedDB database, apart from the books list. */

const DB_NAME = 'lyricsionary-book-covers';
const STORE = 'covers';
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

export async function saveBookCover(bookId: string, cover: string): Promise<void> {
  await run('readwrite', (store) => store.put(cover, bookId));
}

export async function loadBookCover(bookId: string): Promise<string | null> {
  return (await run<string | undefined>('readonly', (store) => store.get(bookId))) ?? null;
}

export async function deleteBookCover(bookId: string): Promise<void> {
  await run('readwrite', (store) => store.delete(bookId));
}
