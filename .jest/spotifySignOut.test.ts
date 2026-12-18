import { isSpotifyConnected, onSpotifySignOut, signOutOfSpotify } from '../src/services/spotify';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) }, Linking: {}, Platform: { OS: 'android' } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));

describe('signing out of Spotify', () => {
  it('tells listeners, so the "connected" flag does not stay on after Spotify refuses the sign-in', async () => {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    await AsyncStorage.setItem('@lyricsionary_spotify_auth', JSON.stringify({ accessToken: 'a', expiresAt: 0 }));
    expect(await isSpotifyConnected()).toBe(true);
    const listener = vi.fn();
    const stop = onSpotifySignOut(listener);
    await signOutOfSpotify();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(await isSpotifyConnected()).toBe(false);
    stop();
    await signOutOfSpotify();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
