import { readFileSync } from 'node:fs';
import { restoreLookupScreenPath, startEmbeddedLookupUrlSync } from '../src/navigation/embeddedLookupUrl';
import { useEmbeddedLookup } from '../src/navigation/embeddedLookup';
import { reloadForUpdate } from '../src/utils/otaResume';

const nav = vi.hoisted(() => ({ current: { name: 'Learn' } as any, root: undefined as any, stored: new Map<string, string>() }));
vi.mock('../src/navigation/navigationRef', () => ({
  navigationRef: { isReady: () => true, getCurrentRoute: () => nav.current, getRootState: () => nav.root },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    setItem: async (k: string, v: string) => void nav.stored.set(k, v),
    getItem: async (k: string) => nav.stored.get(k) ?? null,
    removeItem: async (k: string) => void nav.stored.delete(k),
  },
}));
vi.mock('expo-updates', () => ({ reloadAsync: async () => {} }));
vi.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
vi.mock('../src/store/useStore', () => ({ useStore: { getState: () => ({ currentSongId: 's1' }) } }));
vi.mock('../src/navigation/reviewHost', () => ({ getHostedReview: () => null }));
vi.mock('../src/services/storageWrites', () => ({ flushWrites: async () => {} }));
vi.mock('../src/utils/pendingQuizSaves', () => ({ flushPendingQuizSaves: async () => {} }));

/** A browser tab: its address, and a sessionStorage that lives through a reload */
function browser(path: string) {
  const session = new Map<string, string>();
  const location = { pathname: path, search: '' };
  const g = globalThis as any;
  g.window = {
    location,
    history: {
      state: null,
      replaceState: (_s: unknown, _t: string, url: string) => {
        const [pathname, search] = url.split('?');
        location.pathname = pathname;
        location.search = search ? `?${search}` : '';
      },
    },
    sessionStorage: {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => void session.set(k, v),
      removeItem: (k: string) => void session.delete(k),
    },
  };
  return { address: () => location.pathname + location.search, location };
}

describe('a reload with Word Details beside a song or a book comes back to it, not Words (LYR-367)', () => {
  afterEach(() => {
    useEmbeddedLookup.getState().close();
    delete (globalThis as any).window;
  });
  const openWord = (screen: string) => {
    const tab = browser(screen);
    const stop = startEmbeddedLookupUrlSync(() => screen, () => undefined);
    useEmbeddedLookup.getState().open({ word: 'chante', originalLanguages: ['French'] } as any);
    expect(tab.address()).toBe('/word/chante?lang=French');
    return { tab, stop };
  };

  it.each(['/learn/s1/a-song', '/read', '/book-learn', '/reviews'])('goes back to %s', (screen) => {
    const { tab, stop } = openWord(screen);
    restoreLookupScreenPath();
    expect(tab.address()).toBe(screen);
    stop();
  });
  it('leaves Words on the word', () => {
    const { tab, stop } = openWord('/words');
    restoreLookupScreenPath();
    expect(tab.address()).toBe('/word/chante?lang=French');
    stop();
  });
  it('forgets the screen once the panel closes, and ignores another word link', () => {
    const { tab, stop } = openWord('/read');
    useEmbeddedLookup.getState().close();
    tab.location.pathname = '/word/chante';
    tab.location.search = '?lang=French';
    restoreLookupScreenPath();
    expect(tab.address()).toBe('/word/chante?lang=French');
    useEmbeddedLookup.getState().open({ word: 'danse' } as any);
    tab.location.pathname = '/word/other';
    tab.location.search = '';
    restoreLookupScreenPath();
    expect(tab.address()).toBe('/word/other');
    stop();
  });
  it('runs before the app reads the address', () => {
    expect(readFileSync('App.tsx', 'utf8')).toMatch(/^restoreLookupScreenPath\(\);/m);
  });
});

describe('an update restart from over a screen comes back to that screen (LYR-367)', () => {
  const over = (top: string, behind: string) => {
    nav.stored.clear();
    nav.current = { name: top };
    const tabs = { index: 1, routes: [{ key: 'a', name: behind }, { key: 'b', name: top }], history: [{ key: 'a' }, { key: 'b' }] };
    nav.root = { index: 0, routes: [{ key: 't', name: 'Tabs', state: tabs }] };
  };
  const saved = () => JSON.parse(nav.stored.get('@lyricsionary_ota_resume')!);

  it('reopens the book a word was looked up from, not a song', async () => {
    over('WordLookup', 'Read');
    await reloadForUpdate();
    expect(saved()).toEqual({ songId: '', screen: 'Read' });
  });
  it('reopens the song a word was looked up from', async () => {
    over('WordLookup', 'Learn');
    await reloadForUpdate();
    expect(saved()).toEqual({ songId: 's1', screen: 'Learn' });
  });
  it('is what the update button does', () => {
    expect(readFileSync('src/components/VersionInfo.tsx', 'utf8')).toMatch(/onPress=\{handleUpdateRestart\}/);
  });
});
