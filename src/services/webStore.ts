import { createIdbStore } from './idb';
import { openProfile } from './profiles/openProfile';
import { databaseOf, type ProfileDatabase } from './profiles/databases';

/** A store of the open profile (web only): the first profile's databases keep their names, an added one has its own (LYR-602) */
export const createWebStore = <T = string>(dbName: ProfileDatabase, storeName: string) =>
  createIdbStore<T>(async () => databaseOf(dbName, await openProfile()), storeName);
