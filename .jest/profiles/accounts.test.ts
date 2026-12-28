import type { Song, WordEntry } from '../../src/types';
import { disk, unreadable } from './phoneStorage';

// LYR-602: each profile is linked with one Google account and each account with one profile, so DJ's account never
// syncs another profile. The real storage, stores and sync run here against a made-up cloud

vi.hoisted(() => void ((globalThis as any).__DEV__ = false));
vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }), currentState: 'active' }, Platform: { OS: 'android' } }));

/** Each account's records in the cloud, by uid */
const cloud = new Map<string, Map<string, any>>();
const recordsOf = (uid: string) => cloud.get(uid) ?? cloud.set(uid, new Map()).get(uid)!;
let online = true;
let clock = 10;
const net = () => {
  if (!online) throw Object.assign(new Error('Failed to get documents from server.'), { code: 'unavailable' });
};

vi.mock('firebase/firestore', () => {
  class Timestamp {
    constructor(private ms: number) {}
    static fromMillis(ms: number) { return new Timestamp(ms); }
    toMillis() { return this.ms; }
  }
  const uidOf = (path: string[]) => path[1];
  const docs = (q: any) => {
    net();
    const found = [...recordsOf(q.uid).values()].filter((v) => !q.kind || v.kind === q.kind);
    return { empty: found.length === 0, docs: found.map((v) => ({ data: () => ({ ...v, serverAt: Timestamp.fromMillis(v.serverAt) }) })) };
  };
  const snap = async (ref: any) => {
    net();
    const v = recordsOf(ref.uid).get(ref.id);
    return { exists: () => !!v, data: () => v };
  };
  return {
    Timestamp,
    collection: (_db: unknown, ...path: string[]) => ({ uid: uidOf(path) }),
    doc: (_db: unknown, ...path: string[]) => ({ uid: uidOf(path), id: path[3] }),
    query: (c: any, ...parts: any[]) => ({ uid: c.uid, kind: parts.find((p) => p.kind)?.kind }),
    where: (field: string, _op: string, value: unknown) => (field === 'kind' ? { kind: value } : {}),
    orderBy: () => ({}), limit: () => ({}), startAfter: () => ({}),
    serverTimestamp: () => null,
    getCountFromServer: async (q: any) => ({ data: () => ({ count: docs(q).docs.length }) }),
    getDoc: snap, getDocFromServer: snap,
    getDocs: async (q: any) => docs(q), getDocsFromServer: async (q: any) => docs(q),
    writeBatch: () => {
      const writes: [any, any][] = [];
      return { set: (ref: any, value: any) => void writes.push([ref, value]), commit: async () => { net(); writes.forEach(([ref, value]) => recordsOf(ref.uid).set(ref.id, { ...value, serverAt: clock++ })); } };
    },
  };
});
vi.mock('../../src/services/firebase', () => ({ firestore: () => ({}) }));

/** The account picked in Google's window next */
let picks = { uid: '', email: '' };
let tell: ((user: any) => void) | null = null;
vi.mock('../../src/services/cloudAuth', () => {
  // Firebase keeps the sign-in in storage, so it's the open profile's: this start's storage, not an earlier one's
  const storage = async () => (await import('@react-native-async-storage/async-storage')).default;
  const KEY = 'firebase:authUser';
  return {
    canSignIn: true,
    onCloudUser: (callback: (user: any) => void) => {
      tell = callback;
      void storage().then((s) => s.getItem(KEY)).then((json) => callback(json ? JSON.parse(json) : null));
      return () => {};
    },
    signInWithGoogle: async () => {
      await (await storage()).setItem(KEY, JSON.stringify(picks));
      tell?.({ ...picks });
      return { ...picks };
    },
    signOutCloud: async () => {
      await (await storage()).removeItem(KEY);
      tell?.(null);
    },
  };
});
vi.mock('../../src/services/backup', () => ({ createBackup: async () => ({}) }));
vi.mock('../../src/services/backupFile', () => ({ saveSafetyCopy: async () => {} }));
vi.mock('../../src/services/adoptContexts', () => ({ adoptOrphanedContexts: async () => {} }));
vi.mock('../../src/services/usageTime', () => ({ reloadUsage: async () => {}, saveTime: async () => {} }));
vi.mock('../../src/services/bookText', () => ({ saveBookText: async () => {}, loadBookText: async () => null, deleteBookText: async () => {}, deleteBookFileRef: async () => {} }));
vi.mock('../../src/services/bookCover', () => ({ saveBookCover: async () => {}, loadBookCover: async () => null, deleteBookCover: async () => {} }));

const word = (id: string): WordEntry => ({ id, word: id, language: 'German', pronunciation: '', contexts: [], lastLookedUp: 1 });
const song = (id: string): Song => ({ id, songName: id, artistName: 'A', originalLyrics: 'la', translations: [], createdAt: 1, updatedAt: 1 });
const DJ = { uid: 'dj', email: 'dj@example.com' };
const TEST = { uid: 'test', email: 'test@example.com' };

/** Lets everything started settle */
const settle = async (sync: any) => {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 5));
    await sync.syncDone();
  }
};

/** Starts the app again on the same phone, as App.tsx does */
let stop = () => {};
async function start() {
  // The app before the restart is gone, with any sync it was about to start
  stop();
  vi.resetModules();
  tell = null;
  const { useStore } = await import('../../src/store/useStore');
  const { useBooks } = await import('../../src/store/useBooks');
  const sync = await import('../../src/services/sync/cloudSync');
  const list = await import('../../src/services/profiles/list');
  const open = await import('../../src/services/profiles/openProfile');
  const writes = await import('../../src/services/storageWrites');
  const { useSnippets } = await import('../../src/store/useSnippets');
  await list.loadProfiles();
  await Promise.all([useStore.getState().loadWords(), useStore.getState().loadSongs(), useBooks.getState().loadBooks(), useSnippets.getState().loadSnippets()]);
  stop = () => sync.useSyncStatus.setState({ user: null });
  sync.startCloudSync();
  await settle(sync);
  return {
    useStore, sync, list,
    status: () => sync.useSyncStatus.getState(),
    signIn: async (account: typeof DJ) => {
      picks = account;
      const refused = await sync.signIn().then(() => null, (e: Error) => e.message);
      await settle(sync);
      return refused;
    },
    save: async (words: WordEntry[]) => {
      useStore.setState({ words });
      await writes.persist('@lyricsionary_words', JSON.stringify(words));
      await sync.syncNow();
    },
    go: async (id: string) => {
      await sync.syncDone();
      await writes.flushWrites();
      await open.markOpen(id);
    },
  };
}

const words = (uid: string) => [...recordsOf(uid).values()].filter((r) => r.kind === 'word' && !r.deleted).map((r) => r.id).sort();
const mine = () => Object.fromEntries([...disk].filter(([key]) => !key.startsWith('@profile')).sort());
const cloudText = (uid: string) => JSON.stringify([...recordsOf(uid)]);

/** A phone from before profiles, signed in and synced */
function putPhone({ signedIn = true } = {}) {
  disk.set('@lyricsionary_words', JSON.stringify([word('kalt'), word('warm')]));
  disk.set('@lyricsionary_songs', JSON.stringify([song('s1')]));
  disk.set('@lyricsionary_sync_state', JSON.stringify({ uid: DJ.uid, cursor: 0, hashes: {}, lastSyncAt: 1 }));
  if (signedIn) {
    disk.set('firebase:authUser', JSON.stringify(DJ));
    disk.set('@lyricsionary_cached_user', JSON.stringify(DJ));
  }
}

beforeEach(() => {
  stop();
  disk.clear();
  unreadable.clear();
  cloud.clear();
  online = true;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  putPhone();
});

describe('One account for each profile (LYR-602)', () => {
  it("keeps the first profile's sign-in after the update and links it, also offline", async () => {
    online = false;
    const app = await start();
    expect(app.status().user?.uid).toBe('dj');
    expect((await app.list.readProfileList()).accounts).toEqual({ dj: { profile: 'main', email: DJ.email } });
    online = true;
    await app.sync.syncNow();
    expect(words('dj')).toEqual(['kalt', 'warm']);
  });

  it("leaves the first profile's data and cloud identical over a whole visit to a test profile", async () => {
    const first = await start();
    await first.sync.syncNow();
    const id = await first.list.addProfile({ name: 'Yuki', native: 'Japanese' });
    await first.go(id);
    const before = { disk: mine(), cloud: cloudText('dj') };

    const test = await start();
    // Empty and signed out, though the first profile is signed in
    expect(test.useStore.getState().words).toEqual([]);
    expect(test.status().user).toBeNull();
    // No account yet: nothing syncs
    await test.save([word('neu'), word('alt')]);
    expect([...cloud.keys()].filter((uid) => uid !== 'dj' && recordsOf(uid).size > 0)).toEqual([]);
    // Then with one of its own
    expect(await test.signIn(TEST)).toBeNull();
    expect(words('test')).toEqual(['alt', 'neu']);
    await test.save([word('neu')]);
    expect(words('test')).toEqual(['neu']);
    expect({ disk: mine(), cloud: cloudText('dj') }).toEqual(before);
    await test.go('main');

    const back = await start();
    expect(back.status().user?.uid).toBe('dj');
    expect(back.useStore.getState().words.map((w) => w.id).sort()).toEqual(['kalt', 'warm']);
    expect(words('dj')).toEqual(['kalt', 'warm']);
    expect(words('test')).toEqual(['neu']);
    // Deleting still reaches the first profile's cloud
    await back.save([word('kalt')]);
    expect(words('dj')).toEqual(['kalt']);
  });

  const visit = async () => {
    const first = await start();
    await first.sync.syncNow();
    await first.go(await first.list.addProfile({ name: 'Yuki', native: 'Japanese' }));
    return start();
  };

  it("refuses the first profile's account in an added one, and syncs nothing", async () => {
    const test = await visit();
    await test.save([word('neu')]);
    const before = { disk: mine(), cloud: cloudText('dj') };
    expect(await test.signIn(DJ)).toMatch(/linked with your own profile/);
    expect(test.status().user).toBeNull();
    await test.save([]);
    expect({ disk: mine(), cloud: cloudText('dj') }).toEqual(before);
    // Not after a restart either
    const again = await start();
    expect(again.status().user).toBeNull();
    expect(again.useStore.getState().words).toEqual([]);
    expect(cloudText('dj')).toBe(before.cloud);
  });

  it('refuses it also when the first profile was signed out before the update', async () => {
    disk.delete('firebase:authUser');
    disk.delete('@lyricsionary_cached_user');
    const first = await start();
    expect(first.status().user).toBeNull();
    await first.go(await first.list.addProfile({ name: 'Yuki', native: 'Japanese' }));
    const test = await start();
    expect(await test.signIn(DJ)).toMatch(/linked with your own profile/);
    expect(recordsOf('dj').size).toBe(0);
  });

  it('refuses it after the first profile signs out, and lets the first profile back in', async () => {
    const first = await start();
    await first.sync.signOut();
    await first.go(await first.list.addProfile({ name: 'Yuki', native: 'Japanese' }));
    const test = await start();
    expect(await test.signIn(DJ)).toMatch(/linked with your own profile/);
    await test.go('main');
    const back = await start();
    expect(await back.signIn(DJ)).toBeNull();
    expect(back.status().user?.uid).toBe('dj');
  });

  it('refuses an account that syncs the first profile on another device', async () => {
    const test = await visit();
    recordsOf('laptop').set('word~x', { kind: 'word', id: 'x', data: JSON.stringify(word('x')), deleted: false, serverAt: 1 });
    const before = cloudText('laptop');
    expect(await test.signIn({ uid: 'laptop', email: 'laptop@example.com' })).toMatch(/on another device/);
    expect(cloudText('laptop')).toBe(before);
    expect(test.useStore.getState().words).toEqual([]);
  });

  it("takes an added profile's account on another device in an added profile, never in the first one", async () => {
    const test = await visit();
    await test.signIn(TEST);
    await test.save([word('neu')]);
    // Another phone, where nobody has signed in
    disk.clear();
    disk.set('@lyricsionary_words', JSON.stringify([word('fremd')]));
    const other = await start();
    expect(await other.signIn(TEST)).toMatch(/belongs to an added profile/);
    expect(words('test')).toEqual(['neu']);
    await other.go(await other.list.addProfile({ name: 'Yuki', native: 'Japanese' }));
    const same = await start();
    expect(await same.signIn(TEST)).toBeNull();
    expect(same.useStore.getState().words.map((w) => w.id)).toEqual(['neu']);
    expect(words('test')).toEqual(['neu']);
  });

  it('refuses a second account in a linked profile, also after signing out', async () => {
    const test = await visit();
    await test.signIn(TEST);
    await test.sync.signOut();
    expect(await test.signIn({ uid: 'b', email: 'b@example.com' })).toMatch(/Yuki is linked with test@example.com/);
    expect(recordsOf('b').size).toBe(0);
    expect(await test.signIn(TEST)).toBeNull();
  });

  it('refuses an account another added profile has, until that one is removed', async () => {
    const test = await visit();
    await test.signIn(TEST);
    const { open } = test.list.useProfiles.getState();
    await test.go(await test.list.addProfile({ name: 'Lucía', native: 'Spanish' }));
    const second = await start();
    expect(await second.signIn(TEST)).toMatch(/linked with Yuki/);
    await second.list.removeProfile(open!);
    expect(await second.signIn(TEST)).toBeNull();
  });

  it("doesn't link an account it can't check without internet", async () => {
    const test = await visit();
    online = false;
    expect(await test.signIn(TEST)).toMatch(/without internet/);
    expect(test.status().user).toBeNull();
    expect((await test.list.readProfileList()).accounts.test).toBeUndefined();
    online = true;
    expect(await test.signIn(TEST)).toBeNull();
  });

  it('stops syncing when the profile was removed elsewhere, e.g. in another tab', async () => {
    const test = await visit();
    await test.signIn(TEST);
    const list = JSON.parse(disk.get('@profiles_list')!);
    disk.set('@profiles_list', JSON.stringify({ ...list, accounts: { dj: list.accounts.dj } }));
    const before = cloudText('test');
    await test.save([word('spät')]);
    expect(cloudText('test')).toBe(before);
    expect(test.status().error).toMatch(/nothing was synced/);
  });

  it("syncs nothing while the list of profiles can't be read, and carries on once it can", async () => {
    unreadable.add('@profiles_list');
    vi.resetModules();
    const sync = await import('../../src/services/sync/cloudSync');
    sync.startCloudSync();
    await settle(sync);
    expect(recordsOf('dj').size).toBe(0);
    // Still signed in for the next start
    expect(disk.has('firebase:authUser')).toBe(true);
    unreadable.clear();
    const app = await start();
    expect(app.status().user?.uid).toBe('dj');
  });
});
