import { restoreSpotifyReturnPath, spotifyRedirectUri, startSpotifySignIn } from '../src/services/spotify';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
const openURL = vi.hoisted(() => vi.fn());
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) }, Linking: { openURL }, Platform: { OS: 'web' } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));

const stored = new Map<string, string>();
const assign = vi.fn();
const replaceState = vi.fn();
const location = { origin: 'https://lyricsionary.expo.app', pathname: '/learn/abc/artist-song', search: '?fillIn=true', assign };
vi.stubGlobal('window', {
  location,
  history: { replaceState },
  sessionStorage: {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
    removeItem: (k: string) => void stored.delete(k),
  },
});

describe('connecting Spotify on web (LYR-369)', () => {
  it('signs in in the same tab, not a new one', async () => {
    await startSpotifySignIn();
    expect(openURL).not.toHaveBeenCalled();
    expect(assign).toHaveBeenCalledTimes(1);
    const url = new URL(assign.mock.calls[0][0]);
    expect(url.origin).toBe('https://accounts.spotify.com');
    expect(url.searchParams.get('redirect_uri')).toBe(spotifyRedirectUri());
  });

  it('comes back to the page it started from', () => {
    location.pathname = '/spotify-callback';
    location.search = '?code=c&state=s';
    restoreSpotifyReturnPath();
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/learn/abc/artist-song?fillIn=true');
    // With nothing remembered (another tab, storage off), the app's start
    restoreSpotifyReturnPath();
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/');
  });

  it('leaves any other address alone', () => {
    replaceState.mockClear();
    location.pathname = '/words';
    restoreSpotifyReturnPath();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
