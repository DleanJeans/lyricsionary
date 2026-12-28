import { createIdbStore } from '../../idb';
import { databaseOf, PROFILE_DATABASES } from '../databases';
import { MAIN_PROFILE } from '../types';

/**
 * Where the list of profiles and the open one are kept on web (LYR-602): a database of its own, read again each
 * time, since another tab may have changed it. Phone: rawStore.ts.
 */
const store = createIdbStore('lyricsionary-profiles', 'keyvalue');

export const rawStore = {
  read: (key: string): Promise<string | null> => store.get(key),
  write: (key: string, value: string): Promise<void> => store.put(key, value),
};

/** Saves values in a profile that isn't open */
export async function writeInto(id: string, entries: Record<string, string>): Promise<void> {
  const other = createIdbStore(databaseOf('lyricsionary', id), 'keyvalue');
  for (const [key, value] of Object.entries(entries)) await other.put(key, value);
  (await other.open()).close();
}

/** Reads a key of the first profile, whichever is open */
export async function readFromMain(key: string): Promise<string | null> {
  const main = createIdbStore(databaseOf('lyricsionary', MAIN_PROFILE), 'keyvalue');
  try {
    return await main.get(key);
  } finally {
    await main.open().then((db) => db.close(), () => {});
  }
}

const deleteDatabase = (name: string) =>
  new Promise<boolean>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error);
    // Another tab still holds it: it goes once that tab lets go, and the next start makes sure
    request.onblocked = () => resolve(false);
  });

/** Deletes an added profile's databases and its Google sign-in. True once nothing is left */
export async function deleteStorageOf(id: string): Promise<boolean> {
  const { signOutProfile } = await import('../../cloudAuth');
  await signOutProfile(id).catch((e) => console.warn('Signing the removed profile out failed', e));
  const gone = await Promise.all(PROFILE_DATABASES.map((name) => deleteDatabase(databaseOf(name, id))));
  return gone.every(Boolean);
}
