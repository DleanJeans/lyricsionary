/** One IndexedDB database with a single key-value store (web only), opened on first use */
export function createIdbStore<T = string>(dbName: string | (() => Promise<string>), storeName: string) {
  let dbPromise: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    dbPromise ??= (async () => {
      const name = typeof dbName === 'string' ? dbName : await dbName();
      return new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(storeName);
        request.onsuccess = () => {
          const db = request.result;
          // Lets another tab delete a removed profile's database (LYR-602)
          db.onversionchange = () => db.close();
          resolve(db);
        };
        request.onerror = () => reject(request.error);
      });
    })();
    return dbPromise;
  }

  /** Does one thing with the store and resolves with its result */
  function run<R>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<R>): Promise<R> {
    return open().then(
      (db) =>
        new Promise<R>((resolve, reject) => {
          const request = work(db.transaction(storeName, mode).objectStore(storeName));
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        }),
    );
  }

  return {
    open,
    get: async (key: string): Promise<T | null> => (await run<T | undefined>('readonly', (store) => store.get(key))) ?? null,
    put: async (key: string, value: T): Promise<void> => {
      await run('readwrite', (store) => store.put(value, key));
    },
    remove: async (key: string): Promise<void> => {
      await run('readwrite', (store) => store.delete(key));
    },
  };
}
