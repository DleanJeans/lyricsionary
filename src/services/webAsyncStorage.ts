// AsyncStorage for the web version, kept in IndexedDB instead of localStorage. localStorage holds only
// about 5 MB, less than a library of songs with their translations. metro.config.js points web imports
// of @react-native-async-storage/async-storage here.
//
// Everything is read into memory once, so reads are instant like on the phone; writes go to IndexedDB
// in the background, in order. Each profile has a database of its own (LYR-602, webStore.ts).

import { openProfile } from './profiles/openProfile';
import { MAIN_PROFILE } from './profiles/types';
import { createWebStore } from './webStore';

const STORE = 'keyvalue';
const webStore = createWebStore('lyricsionary', STORE);

let cache: Map<string, string> | null = null;
let ready: Promise<Map<string, string>> | null = null;
let openDb = webStore.open;

function readAll(db: IDBDatabase): Promise<Map<string, string>> {
  return new Promise((resolve, reject) => {
    const map = new Map<string, string>();
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve(map);
      map.set(String(cursor.key), String(cursor.value));
      cursor.continue();
    };
    request.onerror = () => reject(request.error);
  });
}

let writeQueue: Promise<void> = Promise.resolve();

/** Writes (value) or deletes (null) keys in IndexedDB, after the writes before them */
function write(changes: [string, string | null][]): Promise<void> {
  const run = async () => {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const [key, value] of changes) {
        if (value === null) store.delete(key);
        else store.put(value, key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  writeQueue = writeQueue.then(run, run);
  return writeQueue;
}

function load(): Promise<Map<string, string>> {
  if (cache) return Promise.resolve(cache);
  ready ??= (async () => {
    let map: Map<string, string>;
    try {
      map = await readAll(await openDb());
    } catch (e) {
      console.warn('IndexedDB is not available, using localStorage', e);
      map = new Map();
      openDb = () => Promise.reject(e);
    }
    // Data saved before the move to IndexedDB is in localStorage: bring it over once. It's the first profile's
    if ((await openProfile().catch(() => null)) === MAIN_PROFILE) try {
      const moved: [string, string][] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key === null || !key.startsWith('@lyricsionary_') || map.has(key)) continue;
        const value = localStorage.getItem(key);
        if (value !== null) moved.push([key, value]);
      }
      if (moved.length > 0) {
        for (const [key, value] of moved) map.set(key, value);
        await write(moved);
        for (const [key] of moved) localStorage.removeItem(key);
      }
    } catch {
      // No localStorage, or IndexedDB failed: keep what's in localStorage there
    }
    cache = map;
    return map;
  })();
  return ready;
}

type Callback<T = void> = (error?: Error | null, result?: T) => void;

const AsyncStorage = {
  /** Tells services/profiles that profiles are really kept apart in this build */
  profileScoped: true,
  async getItem(key: string, callback?: Callback<string | null>): Promise<string | null> {
    const value = (await load()).get(key) ?? null;
    callback?.(null, value);
    return value;
  },
  async setItem(key: string, value: string, callback?: Callback): Promise<void> {
    (await load()).set(key, value);
    await write([[key, value]]);
    callback?.(null);
  },
  async removeItem(key: string, callback?: Callback): Promise<void> {
    (await load()).delete(key);
    await write([[key, null]]);
    callback?.(null);
  },
  async mergeItem(key: string, value: string, callback?: Callback): Promise<void> {
    const map = await load();
    const old = map.get(key);
    const merged = old ? JSON.stringify({ ...JSON.parse(old), ...JSON.parse(value) }) : value;
    map.set(key, merged);
    await write([[key, merged]]);
    callback?.(null);
  },
  async clear(callback?: Callback): Promise<void> {
    const map = await load();
    const keys = [...map.keys()];
    map.clear();
    await write(keys.map((key) => [key, null]));
    callback?.(null);
  },
  async getAllKeys(callback?: Callback<readonly string[]>): Promise<readonly string[]> {
    const keys = [...(await load()).keys()];
    callback?.(null, keys);
    return keys;
  },
  async multiGet(keys: readonly string[], callback?: Callback<readonly [string, string | null][]>): Promise<readonly [string, string | null][]> {
    const map = await load();
    const result = keys.map((key) => [key, map.get(key) ?? null] as [string, string | null]);
    callback?.(null, result);
    return result;
  },
  async multiSet(pairs: readonly (readonly [string, string])[], callback?: Callback): Promise<void> {
    const map = await load();
    for (const [key, value] of pairs) map.set(key, value);
    await write(pairs.map(([key, value]) => [key, value]));
    callback?.(null);
  },
  async multiRemove(keys: readonly string[], callback?: Callback): Promise<void> {
    const map = await load();
    for (const key of keys) map.delete(key);
    await write(keys.map((key) => [key, null]));
    callback?.(null);
  },
  async multiMerge(pairs: readonly (readonly [string, string])[], callback?: Callback): Promise<void> {
    for (const [key, value] of pairs) await AsyncStorage.mergeItem(key, value);
    callback?.(null);
  },
  flushGetRequests() {},
};

export default AsyncStorage;
