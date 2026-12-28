import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Where the list of profiles and the open one are kept (LYR-602): the phone's storage itself, outside of every
 * profile. metro.config.js leaves the package as it is only in this folder; the rest of the app gets scopedAsyncStorage. Nothing else belongs in
 * this folder.
 * Web: rawStore.web.ts.
 */
export const rawStore = {
  read: (key: string): Promise<string | null> => AsyncStorage.getItem(key),
  write: (key: string, value: string): Promise<void> => AsyncStorage.setItem(key, value),
};

/** What an added profile's keys start with in the phone's storage. Never `@lyricsionary_`, which is the first profile's data */
export const profilePrefix = (id: string) => `@profile_${id}/`;

/** Saves values in a profile that isn't open */
export const writeInto = (id: string, entries: Record<string, string>): Promise<void> =>
  AsyncStorage.multiSet(Object.entries(entries).map(([key, value]) => [profilePrefix(id) + key, value]));

/** Reads a key of the first profile, whichever is open */
export const readFromMain = (key: string): Promise<string | null> => AsyncStorage.getItem(key);

/** Deletes an added profile's saved data and files. True once nothing is left */
export async function deleteStorageOf(id: string): Promise<boolean> {
  const prefix = profilePrefix(id);
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix));
  if (keys.length > 0) await AsyncStorage.multiRemove(keys);
  const { requireOptionalNativeModule } = await import('expo');
  if (requireOptionalNativeModule('FileSystem')) {
    const { Directory, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const folder = new Directory(Paths.document, 'profiles', id);
    if (folder.exists) folder.delete();
  }
  return true;
}
