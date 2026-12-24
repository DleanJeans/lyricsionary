/** One IndexedDB database with a single key-value store (web only), opened on first use */
export function createWebStore(dbName: string, storeName: string) {
  let dbPromise: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    dbPromise ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return dbPromise;
  }

  /** Does one thing with the store and resolves with its result */
  function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const request = work(db.transaction(storeName, mode).objectStore(storeName));
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        }),
    );
  }

  return {
    open,
    get: async (key: string): Promise<string | null> => (await run<string | undefined>('readonly', (store) => store.get(key))) ?? null,
    put: async (key: string, value: string): Promise<void> => {
      await run('readwrite', (store) => store.put(value, key));
    },
    remove: async (key: string): Promise<void> => {
      await run('readwrite', (store) => store.delete(key));
    },
  };
}
