// LYR-664: the phone app starts songs on the phone, not on a computer Spotify is also open on
vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
const platform = { OS: 'android' };
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) }, Linking: {}, Platform: platform }));
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));

const laptop = { id: 'laptop', type: 'Computer', is_active: true };
const phone = { id: 'phone', type: 'Smartphone', is_active: false };
const speaker = { id: 'speaker', type: 'Speaker', is_active: true };

let devices: object[];
let calls: string[];

beforeEach(async () => {
  vi.resetModules();
  platform.OS = 'android';
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const path = url.pathname.replace('/v1', '');
    if (path === '/me/player/devices') return new Response(JSON.stringify({ devices }), { status: 200 });
    calls.push(`${init?.method ?? 'GET'} ${path}${url.search}${path === '/me/player' ? ` ${init?.body}` : ''}`);
    return new Response(null, { status: 204 });
  }));
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@lyricsionary_spotify_auth', JSON.stringify({ accessToken: 'a', expiresAt: Date.now() + 3600000 }));
});

const spotify = () => import('../src/services/spotify');

describe('playing on Spotify from the phone app (LYR-664)', () => {
  it('plays on the phone though the laptop is the active device', async () => {
    devices = [laptop, phone];
    await (await spotify()).playSpotifyTrack('spotify:track:a');
    expect(calls).toEqual(['PUT /me/player/play?device_id=phone']);
  });

  it('keeps a speaker Spotify is on', async () => {
    devices = [phone, speaker];
    await (await spotify()).playSpotifyTrack('spotify:track:a');
    expect(calls).toEqual(['PUT /me/player/play?device_id=speaker']);
  });

  it('asks for Spotify on the phone when only the laptop is open', async () => {
    devices = [laptop];
    await expect((await spotify()).playSpotifyTrack('spotify:track:a')).rejects.toMatchObject({ kind: 'no-device' });
    expect(calls).toEqual([]);
  });

  it('plays directly instead of queueing on the laptop', async () => {
    devices = [laptop, phone];
    await (await spotify()).playQuizTrack('spotify:track:a', 0, { contextType: 'playlist', trackUri: 'spotify:track:b' } as any);
    expect(calls).toEqual(['PUT /me/player/play?device_id=phone']);
  });

  it('moves a paused song from the laptop to the phone on resume', async () => {
    devices = [laptop, phone];
    await (await spotify()).resumeSpotify();
    expect(calls).toEqual(['PUT /me/player {"device_ids":["phone"],"play":true}']);
  });

  it('leaves the web playing where Spotify is active', async () => {
    platform.OS = 'web';
    devices = [laptop, phone];
    await (await spotify()).playSpotifyTrack('spotify:track:a');
    expect(calls).toEqual(['PUT /me/player/play']);
  });
});
