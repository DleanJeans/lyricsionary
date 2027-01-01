// LYR-669: playlists showed 0 songs and "Seeking needs Spotify Premium" after Spotify's 2026 API changes
import { getSpotifyPlaylists, getSpotifyPlaylistTracks, seekSpotify } from '../src/services/spotify';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) }, Linking: {}, Platform: { OS: 'android' } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));

let urls: string[];
const answer = (body: unknown, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    urls.push(input.replace('https://api.spotify.com/v1', ''));
    return new Response(JSON.stringify(body), { status });
  }));

beforeEach(async () => {
  urls = [];
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  await AsyncStorage.setItem('@lyricsionary_spotify_auth', JSON.stringify({ accessToken: 'a', expiresAt: Date.now() + 3600000 }));
});

describe('Spotify playlists', () => {
  it('counts the songs under items, or the old tracks', async () => {
    answer({ items: [{ id: 'a', name: 'New', items: { total: 12 } }, { id: 'b', name: 'Old', tracks: { total: 3 } }] });
    expect((await getSpotifyPlaylists()).map((p) => p.trackCount)).toEqual([12, 3]);
  });

  it('reads the songs from /items', async () => {
    answer({ items: [{ item: { name: 'Song', artists: [{ name: 'A' }, { name: 'B' }] } }, { item: null }] });
    expect(await getSpotifyPlaylistTracks('p')).toEqual([{ name: 'Song', artists: 'A, B' }]);
    expect(urls[0].startsWith('/playlists/p/items?')).toBe(true);
  });

  it("doesn't blame a playlist it can't open on Premium or a missing device", async () => {
    answer({ error: { status: 403, message: 'Forbidden' } }, 403);
    await expect(getSpotifyPlaylistTracks('p')).rejects.toMatchObject({ kind: 'failed', message: 'Spotify refused this (403): Forbidden' });
    answer({}, 404);
    await expect(getSpotifyPlaylistTracks('p')).rejects.toMatchObject({ kind: 'not-found' });
  });

  it('still says when Premium is what is missing, or no device is on', async () => {
    answer({ error: { status: 403, reason: 'PREMIUM_REQUIRED', message: 'Player command failed: Premium required' } }, 403);
    await expect(seekSpotify(0)).rejects.toMatchObject({ kind: 'premium' });
    answer({}, 404);
    await expect(seekSpotify(0)).rejects.toMatchObject({ kind: 'no-device' });
  });
});
