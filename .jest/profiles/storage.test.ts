import { disk, unreadable } from './phoneStorage';

// LYR-602: an added profile must never read, change or delete the first profile's data, whatever happens

vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

const MINE: Record<string, string> = {
  '@lyricsionary_words': '[{"id":"kalt"}]',
  '@lyricsionary_songs': '[{"id":"s1"}]',
  '@lyricsionary_native_languages': '["Vietnamese"]',
  'firebase:authUser:key:[DEFAULT]': '{"uid":"dj"}',
};

/** Starts the app again, on the same phone */
async function start() {
  vi.resetModules();
  const storage = (await import('@react-native-async-storage/async-storage')).default;
  return { storage, open: await import('../../src/services/profiles/openProfile'), list: await import('../../src/services/profiles/list') };
}

const mine = () => Object.fromEntries([...disk].filter(([key]) => !key.startsWith('@profile')));

beforeEach(() => {
  disk.clear();
  unreadable.clear();
  for (const [key, value] of Object.entries(MINE)) disk.set(key, value);
});

async function addAndOpen(name = 'Yuki', native = 'Japanese') {
  const { list, open } = await start();
  const id = await list.addProfile({ name });
  await open.markOpen(id);
  // What its setup saves once it's open (LYR-610)
  disk.set(`@profile_${id}/@lyricsionary_native_languages`, JSON.stringify([native]));
  return id;
}

describe('Profiles on the phone (LYR-602)', () => {
  it('opens the first profile after the update, with every key where it was, and writes nothing', async () => {
    const { storage, open, list } = await start();
    await list.loadProfiles();
    expect(await open.openProfile()).toBe('main');
    expect(await storage.getItem('@lyricsionary_words')).toBe(MINE['@lyricsionary_words']);
    expect([...(await storage.getAllKeys())].sort()).toEqual(Object.keys(MINE).sort());
    expect(Object.fromEntries(disk)).toEqual(MINE);
  });

  it('starts an added profile fully empty, and names it by the native language its setup asks (LYR-610)', async () => {
    const first = await start();
    await first.list.setProfileNative('German');
    expect(disk.has('@profiles_list')).toBe(false);
    const named = await first.list.addProfile({ name: 'Yuki' });
    const id = await first.list.addProfile({ name: ' ' });
    await first.open.markOpen(id);
    const { storage, list } = await start();
    expect(await storage.getAllKeys()).toEqual([]);
    await list.setProfileNative('Japanese');
    const { added } = await list.readProfileList();
    expect(added.map((p) => [p.id, p.name, p.native])).toEqual([[named, 'Yuki', ''], [id, 'Japanese speaker', 'Japanese']]);
    expect(mine()).toEqual(MINE);
    expect(await storage.getItem('@lyricsionary_words')).toBeNull();
    expect(await storage.getItem('firebase:authUser:key:[DEFAULT]')).toBeNull();
  });

  it('keeps every kind of write and delete in the open profile', async () => {
    const id = await addAndOpen();
    const { storage } = await start();
    await storage.setItem('@lyricsionary_words', '[]');
    await storage.multiSet([['@lyricsionary_songs', '[]'], ['other', '1']]);
    await storage.mergeItem('@lyricsionary_x', '{"a":1}');
    expect(await storage.multiGet(['@lyricsionary_words', 'other'])).toEqual([['@lyricsionary_words', '[]'], ['other', '1']]);
    expect(disk.get(`@profile_${id}/@lyricsionary_words`)).toBe('[]');
    await storage.removeItem('@lyricsionary_words');
    await storage.multiRemove(['@lyricsionary_songs', 'firebase:authUser:key:[DEFAULT]']);
    await storage.clear();
    expect(await storage.getAllKeys()).toEqual([]);
    expect(mine()).toEqual(MINE);
  });

  it("doesn't show or clear added profiles' data from the first profile", async () => {
    const id = await addAndOpen();
    const { open } = await start();
    await open.markOpen('main');
    const { storage } = await start();
    expect([...(await storage.getAllKeys())].sort()).toEqual(Object.keys(MINE).sort());
    await storage.clear();
    expect(disk.has(`@profile_${id}/@lyricsionary_native_languages`)).toBe(true);
    expect(disk.has('@profiles_list')).toBe(true);
  });

  it('stays in the profile it started in when another is marked, until the restart', async () => {
    const id = await addAndOpen();
    const { storage, open } = await start();
    await storage.setItem('a', '1');
    await open.markOpen('main');
    await storage.setItem('b', '2');
    expect(disk.get(`@profile_${id}/b`)).toBe('2');
    expect(mine()).toEqual(MINE);
  });

  it("reads and writes nothing while it can't tell which profile is open", async () => {
    await addAndOpen();
    unreadable.add('@profiles_open');
    const { storage } = await start();
    const before = Object.fromEntries(disk);
    await expect(storage.getItem('@lyricsionary_words')).rejects.toThrow();
    await expect(storage.setItem('@lyricsionary_words', '[]')).rejects.toThrow();
    expect(Object.fromEntries(disk)).toEqual(before);
    // Readable again: the added profile, not the first one
    unreadable.clear();
    expect(await storage.getItem('@lyricsionary_native_languages')).toBe('["Japanese"]');
  });

  it("stays in the added profile when the list is damaged, and doesn't save over the list", async () => {
    await addAndOpen();
    disk.set('@profiles_list', '{"added"');
    const { storage, list } = await start();
    expect(await storage.getItem('@lyricsionary_native_languages')).toBe('["Japanese"]');
    await expect(list.addProfile({ name: 'X' })).rejects.toThrow();
    expect(disk.get('@profiles_list')).toBe('{"added"');
  });

  it('removes an added profile whole, and nothing else', async () => {
    const yuki = await addAndOpen();
    const lucia = await addAndOpen('Lucía', 'Spanish');
    const { list, open } = await start();
    await open.markOpen('main');
    const again = await start();
    await again.list.removeProfile(yuki);
    expect([...disk.keys()].filter((key) => key.includes(yuki))).toEqual([]);
    expect([...disk.keys()].some((key) => key.includes(lucia))).toBe(true);
    expect((await again.list.readProfileList()).added.map((p) => p.name)).toEqual(['Lucía']);
    expect(mine()).toEqual(MINE);
    void list;
  });

  it('opens the first profile after the open one is removed, and deletes its data then', async () => {
    const id = await addAndOpen();
    const first = await start();
    await first.storage.setItem('@lyricsionary_words', '[]');
    await first.list.removeProfile(id);
    // Stopped here, before the app restarted by itself: the data is still there, but can't be opened
    const { storage, open, list } = await start();
    expect(await open.openProfile()).toBe('main');
    expect(await storage.getItem('@lyricsionary_words')).toBe(MINE['@lyricsionary_words']);
    await list.loadProfiles();
    expect([...disk.keys()].filter((key) => key.includes(id) && key !== '@profiles_open')).toEqual([]);
    expect(mine()).toEqual(MINE);
  });

  it('never removes the first profile', async () => {
    const { list } = await start();
    await expect(list.removeProfile('main')).rejects.toThrow();
    expect(mine()).toEqual(MINE);
  });

  it('offers profiles on the phone: only a storage that keeps them apart says so', async () => {
    const { storage } = await start();
    expect((storage as any).profileScoped).toBe(true);
    vi.doMock('expo-updates', () => ({}));
    vi.doMock('expo-notifications', () => ({}));
    vi.doMock('react-native', () => ({ Platform: { OS: 'android' }, AppState: { addEventListener: () => {} }, TurboModuleRegistry: { get: () => null } }));
    vi.doMock('../../src/services/sync/cloudSync', () => ({ syncDone: async () => {} }));
    vi.doMock('../../src/services/usageTime', () => ({ saveTime: async () => {} }));
    expect((await import('../../src/services/profiles/switchProfile')).canUseProfiles).toBe(true);
  });

  it('renames both kinds', async () => {
    const id = await addAndOpen();
    const { list } = await start();
    await list.renameProfile(id, ' Yuki 2 ');
    await list.renameProfile('main', 'DJ');
    const saved = await list.readProfileList();
    expect([saved.mainName, saved.added[0].name]).toEqual(['DJ', 'Yuki 2']);
  });
});
