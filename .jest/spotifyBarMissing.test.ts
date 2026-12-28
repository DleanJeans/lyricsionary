import AsyncStorage from '@react-native-async-storage/async-storage';
import { findSpotifyTrack, isFoundTrack } from '../src/services/spotify';
import { showsSpotifyMenu } from '../src/utils/spotifyMenu';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) }, Linking: {}, Platform: { OS: 'android' } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));

describe('Spotify controls in Learn (LYR-616)', () => {
  it('keeps the header icon while the bar is swiped away', () => {
    expect(showsSpotifyMenu({ timings: 'ready', isThisSong: true }, true)).toBe(true);
    expect(showsSpotifyMenu({ timings: 'ready', isThisSong: true }, false)).toBe(false);
  });

  it('knows the track it found for a song, whatever Spotify calls the artists', async () => {
    await AsyncStorage.setItem('@lyricsionary_spotify_auth', JSON.stringify({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 3600_000 }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ tracks: { items: [{ uri: 'spotify:track:1', name: 'Tag am Meer - Remastered', duration_ms: 1000 }] } }), { status: 200 }))
    );
    await findSpotifyTrack('Tag am Meer', 'A feat. B');
    expect(isFoundTrack('Tag am Meer', 'A feat. B', 'spotify:track:1')).toBe(true);
    expect(isFoundTrack('Tag am Meer', 'A feat. B', 'spotify:track:2')).toBe(false);
    // Another song's title: the loose search answered with something else
    await findSpotifyTrack('Sommer', 'A');
    expect(isFoundTrack('Sommer', 'A', 'spotify:track:1')).toBe(false);
    vi.unstubAllGlobals();
  });
});
