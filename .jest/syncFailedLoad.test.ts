import { docId, hashText } from '../src/services/sync/records';
import type { Song, WordEntry } from '../src/types';

// LYR-476: saved data that fails to load at start must not sync as deletions, or be saved over

const storage = new Map<string, string>();
/** Keys whose read throws, like Android's "Row too big to fit into CursorWindow" */
const unreadable = new Set<string>();
const read = (key: string) => {
  if (unreadable.has(key)) throw new Error(`Row too big: ${key}`);
  return storage.get(key) ?? null;
};
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => read(key),
    setItem: async (key: string, value: string) => void storage.set(key, value),
    removeItem: async (key: string) => void storage.delete(key),
    multiGet: async (keys: string[]) => keys.map((key) => [key, read(key)]),
    getAllKeys: async () => [...storage.keys()],
  },
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }), currentState: 'active' }, Platform: { OS: 'android' } }));

vi.hoisted(() => void ((globalThis as any).__DEV__ = false));

/** The cloud's records by document id, and what each sync sent */
const cloud = new Map<string, any>();
const sent: any[] = [];
vi.mock('firebase/firestore', () => {
  class Timestamp {
    constructor(private ms: number) {}
    static fromMillis(ms: number) { return new Timestamp(ms); }
    toMillis() { return this.ms; }
  }
  return {
    Timestamp,
    collection: () => ({}),
    doc: (_db: unknown, ...path: string[]) => path[path.length - 1],
    query: () => ({}),
    where: () => ({}), orderBy: () => ({}), limit: () => ({}), startAfter: () => ({}),
    serverTimestamp: () => Timestamp.fromMillis(2),
    getCountFromServer: async () => ({ data: () => ({ count: 0 }) }),
    getDoc: async () => ({ exists: () => false }),
    getDocs: async () => ({ docs: [...cloud.values()].map((v) => ({ data: () => ({ ...v, serverAt: Timestamp.fromMillis(v.serverAt === 1 ? 1 : 2) }) })) }),
    writeBatch: () => {
      const writes: [string, any][] = [];
      return {
        set: (id: string, value: any) => void writes.push([id, value]),
        commit: async () => writes.forEach(([id, value]) => { cloud.set(id, value); sent.push(value); }),
      };
    },
  };
});
vi.mock('../src/services/firebase', () => ({ firestore: () => ({}) }));
vi.mock('../src/services/cloudAuth', () => ({ canSignIn: false, onCloudUser: () => {}, signInWithGoogle: async () => null, signOutCloud: async () => {} }));
vi.mock('../src/services/backup', () => ({ createBackup: async () => ({}) }));
vi.mock('../src/services/backupFile', () => ({ saveSafetyCopy: () => {} }));
vi.mock('../src/services/adoptContexts', () => ({ adoptOrphanedContexts: async () => {} }));
vi.mock('../src/services/usageTime', () => ({ reloadUsage: async () => {}, saveTime: async () => {} }));
vi.mock('../src/services/bookText', () => ({ saveBookText: async () => {}, loadBookText: async () => null, deleteBookText: async () => {}, deleteBookFileRef: async () => {} }));
vi.mock('../src/services/bookCover', () => ({ saveBookCover: async () => {}, loadBookCover: async () => null, deleteBookCover: async () => {} }));

const WORDS = '@lyricsionary_words';
const SONGS = '@lyricsionary_songs';
const BOOKS = '@lyricsionary_books';
const IGNORED = '@lyricsionary_ignored_words';

const word = (id: string): WordEntry => ({ id, word: id, language: 'German', pronunciation: '', contexts: [], lastLookedUp: 1 });
const song = (id: string): Song => ({ id, songName: id, artistName: 'A', originalLyrics: 'la', translations: [], createdAt: 1, updatedAt: 1 });
const book = { id: 'b1', title: 'B', languages: ['German'], format: 'epub', fileHash: 'h', chapters: [], wordCount: 0, importedAt: 1, driveAt: 1, position: { chapter: 0, paragraph: 0 } };

/** A device that synced its words, songs and book before, then starts the app again */
async function start(broken: () => void) {
  vi.resetModules();
  storage.clear();
  unreadable.clear();
  cloud.clear();
  sent.length = 0;
  storage.set(WORDS, JSON.stringify([word('kalt'), word('warm')]));
  storage.set(SONGS, JSON.stringify([song('s1')]));
  storage.set(BOOKS, JSON.stringify([book]));
  storage.set(IGNORED, JSON.stringify([{ word: 'und', language: 'German' }]));
  const hashes = Object.fromEntries(
    [['word', 'kalt'], ['word', 'warm'], ['song', 's1'], ['book', 'b1']].map(([kind, id]) => [docId(kind as any, id), hashText('as synced')])
  );
  storage.set('@lyricsionary_sync_state', JSON.stringify({ uid: 'u', cursor: 1, hashes, lastSyncAt: 1, booksRead: true }));
  broken();
  // The account is linked with this profile by signing in (LYR-602)
  storage.set('@profiles_list', JSON.stringify({ added: [], accounts: { u: { profile: 'main', email: null } } }));
  const { useStore } = await import('../src/store/useStore');
  const { useBooks } = await import('../src/store/useBooks');
  const sync = await import('../src/services/sync/cloudSync');
  const writes = await import('../src/services/storageWrites');
  await Promise.all([
    useStore.getState().loadWords(),
    useStore.getState().loadSongs(),
    useStore.getState().loadIgnoredWords(),
    useBooks.getState().loadBooks().catch(() => {}),
  ]);
  sync.useSyncStatus.setState({ user: { uid: 'u' } as any });
  return { useStore, useBooks, sync, writes };
}

/** The cloud holding what this device sent at its last sync */
function putInCloud() {
  const records: [string, string, unknown][] = [
    ['word', 'kalt', word('kalt')], ['word', 'warm', word('warm')], ['song', 's1', song('s1')], ['book', 'b1', book],
    ['key', 'ignored_words', [{ word: 'und', language: 'German' }]],
  ];
  const state = JSON.parse(storage.get('@lyricsionary_sync_state')!);
  for (const [kind, id, value] of records) {
    const data = JSON.stringify(value);
    cloud.set(docId(kind as any, id), { kind, id, data, deleted: false, serverAt: 1 });
    state.hashes[docId(kind as any, id)] = hashText(data);
  }
  storage.set('@lyricsionary_sync_state', JSON.stringify(state));
}

const deleted = () => sent.filter((r) => r.deleted).map((r) => `${r.kind}:${r.id}`);

describe('Saved data that fails to load (LYR-476)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  const failures: [string, () => void][] = [
    ['words that cannot be read', () => unreadable.add(WORDS)],
    ['songs that cannot be read', () => unreadable.add(SONGS)],
    ['books that cannot be read', () => unreadable.add(BOOKS)],
    ['words that are not JSON', () => storage.set(WORDS, '[{"id"')],
    ['songs that are not JSON', () => storage.set(SONGS, '[{"id"')],
    ['books that are not JSON', () => storage.set(BOOKS, '[{"id"')],
  ];
  for (const [name, broken] of failures) {
    it(`sends nothing for ${name}`, async () => {
      const { sync } = await start(broken);
      await sync.syncNow();
      expect(sent).toEqual([]);
      expect(sync.useSyncStatus.getState().error).toMatch(/nothing was synced/);
    });
  }

  it('does not save over the stored words, songs or ignored words', async () => {
    const { useStore, writes } = await start(() => { unreadable.add(WORDS); unreadable.add(SONGS); unreadable.add(IGNORED); });
    const before = [storage.get(WORDS), storage.get(SONGS), storage.get(IGNORED)];
    await useStore.getState().addOrUpdateWord('neu', 'German');
    await useStore.getState().saveSong('n', 'a', 'x', ['German'], []);
    await useStore.getState().ignoreWords(['der'], 'German');
    await writes.flushWrites();
    expect([storage.get(WORDS), storage.get(SONGS), storage.get(IGNORED)]).toEqual(before);
  });

  it('does not save over a books list that did not load', async () => {
    const { useBooks, writes } = await start(() => storage.set(BOOKS, '[{"id"'));
    useBooks.getState().linkVersions('x', 'y');
    await writes.flushWrites();
    expect(storage.get(BOOKS)).toBe('[{"id"');
  });

  it('syncs again once the words load, and still sends real deletions', async () => {
    const { useStore, sync } = await start(() => unreadable.add(WORDS));
    await sync.syncNow();
    expect(sent).toEqual([]);
    unreadable.clear();
    await sync.syncNow();
    expect(useStore.getState().words.map((w) => w.id)).toEqual(['kalt', 'warm']);
    expect(deleted()).toEqual([]);
    await useStore.getState().deleteWord('kalt');
    await sync.syncNow();
    expect(deleted()).toEqual(['word:kalt']);
  });

  // LYR-475: the store itself can be wiped, wholly or partly, while the user stays signed in
  const wipes: [string, () => void][] = [
    ['the whole store', () => storage.clear()],
    ['everything but the sync state', () => [WORDS, SONGS, BOOKS, IGNORED].forEach((key) => storage.delete(key))],
  ];
  for (const [name, wipe] of wipes) {
    it(`restores from the cloud after ${name} is wiped, and deletes nothing there`, async () => {
      let wiped = false;
      const { useStore, sync } = await start(() => {
        putInCloud();
        wipe();
        wiped = true;
      });
      expect(wiped).toBe(true);
      await sync.syncNow();
      expect(deleted()).toEqual([]);
      expect(useStore.getState().words.map((w) => w.id).sort()).toEqual(['kalt', 'warm']);
      expect(useStore.getState().songs.map((s) => s.id)).toEqual(['s1']);
    });
  }

  it('keeps the cloud\'s words when a word is saved after a wipe and before the sync', async () => {
    const { useStore, sync } = await start(() => { putInCloud(); storage.delete(WORDS); });
    await useStore.getState().addOrUpdateWord('neu', 'German');
    await sync.syncNow();
    expect(deleted()).toEqual([]);
    expect(useStore.getState().words.map((w) => w.word).sort()).toEqual(['kalt', 'neu', 'warm']);
  });

  it('restores a list wiped while the app runs instead of deleting it in the cloud', async () => {
    const { sync } = await start(putInCloud);
    storage.delete(IGNORED);
    await sync.syncNow();
    expect(deleted()).toEqual([]);
    expect(storage.get(IGNORED)).toContain('und');
  });

  it('takes known words\' Wiktionary lookups from another device, and sends its own (LYR-467)', async () => {
    const { sync, writes } = await start(putInCloud);
    const { packLookup, rememberLookup } = await import('../src/utils/knownLookups');
    const { peekWiktionaryDefinitions, WIKTIONARY_SUGGESTIONS_VERSION } = await import('../src/utils/wiktionary');
    const theirs = packLookup({ word: 'kalt', language: 'german', v: WIKTIONARY_SUGGESTIONS_VERSION, day: 20000, definitions: [{ partOfSpeech: 'Adjective', text: 'cold' }] });
    cloud.set('lookup~german~kalt', { kind: 'lookup', id: 'german~kalt', data: theirs, deleted: false, serverAt: 1 });
    rememberLookup({ word: 'warm', language: 'German', definitions: [{ partOfSpeech: 'Adjective', text: 'warm' }] });
    await sync.syncNow();
    expect(sync.useSyncStatus.getState().error).toBeNull();
    expect(peekWiktionaryDefinitions('kalt', 'German')).toEqual([{ partOfSpeech: 'Adjective', text: 'cold' }]);
    expect(sent.filter((r) => r.kind === 'lookup').map((r) => r.id)).toEqual(['german~warm']);
    await writes.flushWrites();
    expect([...storage].some(([key, value]) => key.includes('known_lookups') && value.includes('cold'))).toBe(true);
    // Nothing changed: nothing is sent again
    sent.length = 0;
    await sync.syncNow();
    expect(sent).toEqual([]);
  });
});
