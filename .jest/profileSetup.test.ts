import { LANGUAGES } from '../src/constants/languages';
import { emptyLibraryMessage, fitScale, isEmptyProfile, languageOfLocale, setupLanguages, startLabel } from '../src/utils/profileSetup';
import { setupLines } from '../src/utils/setupLines';
import { readsCyrillic } from '../src/utils/alphabetSetting';

const EMPTY = { songs: [], words: [], books: [], snippets: [], learning: [] };

// LYR-610: a new profile is asked its native language and what it learns
describe('the setup of a new profile', () => {
  it('is only for a profile with nothing in it', () => {
    expect(isEmptyProfile(EMPTY)).toBe(true);
    for (const key of Object.keys(EMPTY)) expect(isEmptyProfile({ ...EMPTY, [key]: ['x'] })).toBe(false);
  });

  it("finds the device's language by its locale", () => {
    expect(languageOfLocale('vi-VN')).toBe('Vietnamese');
    expect(languageOfLocale('de_AT')).toBe('German');
    expect(languageOfLocale('nb-NO')).toBe('Norwegian');
    expect(languageOfLocale('xx')).toBeUndefined();
    expect(languageOfLocale(undefined)).toBeUndefined();
  });

  it('lists every language as native, and all but the native one to learn', () => {
    expect(setupLanguages('native', 'German', '')).toHaveLength(LANGUAGES.length);
    const learn = setupLanguages('learn', 'German', '').map((l) => l.name);
    expect(learn).toHaveLength(LANGUAGES.length - 1);
    expect(learn).not.toContain('German');
  });

  it('finds a language by its English name and by its own', () => {
    expect(setupLanguages('native', '', 'viet').map((l) => l.name)).toEqual(['Vietnamese']);
    expect(setupLanguages('native', '', 'Tiếng').map((l) => l.name)).toContain('Vietnamese');
    expect(setupLanguages('native', '', 'zzz')).toEqual([]);
  });

  it('says what it starts with, and what the empty Library is for', () => {
    expect(startLabel([])).toBe('Pick a language');
    expect(startLabel(['French'])).toBe('Start with French');
    expect(startLabel(['French', 'Russian'])).toBe('Start with French and Russian');
    expect(startLabel(['French', 'Russian', 'German'])).toBe('Start with 3 languages');
    expect(emptyLibraryMessage([])).toBe('Add brings in a song, book or snippet.');
    expect(emptyLibraryMessage(['French', 'Russian', 'German'])).toBe('Add a song, book or snippet in French, Russian or German.');
  });

  it('shows a line in another language than the native one, whatever is picked', () => {
    for (const { name } of LANGUAGES) {
      const { language, line, meaning } = setupLines(name);
      expect(language).not.toBe(name);
      expect(line[1]).toBeTruthy();
      if (meaning) expect(meaning[1]).toBeTruthy();
    }
    expect(setupLines('English', 'Russian').language).toBe('Russian');
  });

  it('draws a line too long for one line smaller, and no other', () => {
    expect(fitScale(300, 200)).toBe(1);
    expect(fitScale(300, 400)).toBe(0.75);
    expect(fitScale(0, 400)).toBe(1);
  });

  it('leaves the alphabet off for who reads Cyrillic already', () => {
    expect(readsCyrillic('Ukrainian')).toBe(true);
    expect(readsCyrillic('Vietnamese')).toBe(false);
  });
});

describe('when the setup shows', () => {
  const stores: Record<string, unknown[]> = { songs: [], words: [], books: [], snippets: [] };
  const disk = new Map<string, string>();
  const loaded = new Set<string>();
  const saved: Record<string, unknown> = {};

  async function service() {
    vi.resetModules();
    vi.doMock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async (key: string) => disk.get(key) ?? null } }));
    vi.doMock('../src/hooks/usePersistedState', () => ({ setPersistedState: async (key: string, value: unknown) => void (saved[key] = value), usePersistedState: () => [], watchPersistedState: async () => {} }));
    vi.doMock('../src/store/useStore', () => ({ WORDS_KEY: '@lyricsionary_words', useStore: { getState: () => stores } }));
    vi.doMock('../src/store/useBooks', () => ({ BOOKS_KEY: '@lyricsionary_books', useBooks: { getState: () => stores } }));
    vi.doMock('../src/store/useSnippets', () => ({ SNIPPETS_KEY: '@lyricsionary_snippets', useSnippets: { getState: () => stores } }));
    vi.doMock('../src/services/storageWrites', () => ({ hasLoaded: (key: string) => loaded.has(key), flushWrites: async () => {} }));
    vi.doMock('../src/services/sync/cloudSync', () => ({ CACHED_USER_KEY: '@lyricsionary_cached_user' }));
    vi.doMock('../src/services/profiles/openProfile', () => ({ openProfile: async () => 'main' }));
    vi.doMock('../src/services/profiles/list', () => ({ setProfileNative: async (native: string) => void (saved.named = native) }));
    return import('../src/services/profileSetup');
  }

  beforeEach(() => {
    for (const key of Object.keys(stores)) stores[key] = [];
    for (const key of Object.keys(saved)) delete saved[key];
    disk.clear();
    for (const key of ['songs', 'words', 'books', 'snippets']) loaded.add(`@lyricsionary_${key}`);
  });
  afterEach(() => {
    vi.doUnmock('@react-native-async-storage/async-storage');
    vi.resetModules();
  });

  it('shows once for an empty profile', async () => {
    const { profileSetupNeeded } = await service();
    disk.set('@lyricsionary_native_languages', '["Vietnamese","English"]');
    expect(await profileSetupNeeded()).toMatchObject({ native: 'Vietnamese', added: false, signedIn: false });
    disk.set('@lyricsionary_profile_setup', 'true');
    expect(await profileSetupNeeded()).toBeNull();
  });

  it('never shows over saved data, nor when that data could not be read', async () => {
    const { profileSetupNeeded } = await service();
    stores.words = [{ id: 'kalt' }];
    expect(await profileSetupNeeded()).toBeNull();
    stores.words = [];
    loaded.delete('@lyricsionary_words');
    expect(await profileSetupNeeded()).toBeNull();
  });

  it('saves the answers, and keeps the native languages there were', async () => {
    const { finishProfileSetup } = await service();
    disk.set('@lyricsionary_native_languages', '["English","German"]');
    await finishProfileSetup({ native: 'German', learning: ['French', 'Russian'], russianAlphabet: false, koreanAlphabet: true });
    expect(saved).toMatchObject({
      '@lyricsionary_profile_setup': true,
      '@lyricsionary_native_languages': ['German', 'English'],
      '@lyricsionary_learning_languages': ['French', 'Russian'],
      '@lyricsionary_russian_alphabet': false,
      named: 'German',
    });
    expect((saved['@lyricsionary_learn_from'] as { default: string }).default).toBe('German');
  });

  it('leaves the alphabet switch alone without Russian, and saves nothing else when skipped', async () => {
    const { finishProfileSetup } = await service();
    await finishProfileSetup({ native: 'German', learning: ['French'], russianAlphabet: true, koreanAlphabet: true });
    expect(saved).not.toHaveProperty('@lyricsionary_russian_alphabet');
    expect(saved).not.toHaveProperty('@lyricsionary_korean_alphabet');
    for (const key of Object.keys(saved)) delete saved[key];
    await finishProfileSetup();
    expect(saved).toEqual({ '@lyricsionary_profile_setup': true });
  });
});
