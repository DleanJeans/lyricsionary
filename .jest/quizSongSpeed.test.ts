// LYR-169: how long a review's next song takes to start on Spotify, against a fake Spotify with a fixed delay per request
vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) }, Linking: {}, Platform: { OS: 'web' } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));

const LATENCY = 150;

interface Fake {
  log: { at: number; what: string }[];
  playing: string;
  context: string | null;
  queue: string[];
  volume: number | null;
}

function fakeSpotify(fake: Fake) {
  return vi.fn(async (input: string, init?: RequestInit) => {
    await new Promise((r) => setTimeout(r, LATENCY));
    const url = new URL(input);
    const method = init?.method ?? 'GET';
    const path = url.pathname.replace('/v1', '');
    fake.log.push({ at: Date.now(), what: `${method} ${url.host === 'lrclib.net' ? 'lrclib' : path}` });
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url.host === 'lrclib.net') return new Response('null', { status: 404 });
    if (path === '/search') {
      const q = url.searchParams.get('q') ?? '';
      const name = /track:(\S+)/.exec(q)?.[1] ?? q.split(' ')[0];
      return json({ tracks: { items: [{ uri: `spotify:track:${name}`, duration_ms: 200000, name, album: { name: 'A' } }] } });
    }
    if (path === '/me/player' && method === 'GET')
      return json({ is_playing: true, progress_ms: 1000, item: { name: fake.playing, uri: `spotify:track:${fake.playing}`, duration_ms: 200000, artists: [{ name: 'X' }] }, context: fake.context ? { type: fake.context } : null });
    if (path === '/me/player/devices') return json({ devices: [{ id: 'd', is_active: true, type: 'Computer', volume_percent: fake.volume, supports_volume: fake.volume !== null }] });
    if (path === '/me/player/queue' && method === 'GET') return json({ queue: fake.queue.map((uri) => ({ uri })) });
    if (path === '/me/player/queue') fake.queue.unshift(url.searchParams.get('uri')!);
    if (path === '/me/player/next') fake.playing = fake.queue.shift()!.split(':').pop()!;
    if (path === '/me/player/play') fake.playing = JSON.parse(String(init?.body)).uris[0].split(':').pop();
    return new Response(null, { status: 204 });
  });
}

async function timeSwitch(fake: Fake, songName: string, prepare = false) {
  const spotify = await import('../src/services/spotify');
  const song = { id: songName, songName, artistName: 'X', originalLyrics: 'a\nb\nquizzed\nc\nd', translatedLyrics: '' } as any;
  if (prepare && 'prepareQuizSong' in spotify) {
    const done = (spotify as any).prepareQuizSong(songName, 'X', { song, line: 'quizzed' });
    await vi.runAllTimersAsync();
    await done;
  }
  fake.log = [];
  const start = Date.now();
  let resolvedAt = 0;
  const done = spotify.playQuizSong(songName, 'X', true, { song, line: 'quizzed' }).then(() => (resolvedAt = Date.now()));
  await vi.runAllTimersAsync();
  await done;
  const started = fake.log.filter((l) => /next|play$|seek/.test(l.what)).pop()!.at - start;
  return { started, total: resolvedAt - start, requests: fake.log.length, log: fake.log };
}

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@lyricsionary_spotify_auth', JSON.stringify({ accessToken: 'a', expiresAt: Date.now() + 3600000 }));
  await AsyncStorage.setItem('@lyricsionary_quiz_song_mode', 'true');
});
afterEach(() => vi.useRealTimers());

describe('switching the quiz song (LYR-169)', () => {
  it('starts a new song from a playlist fast', async () => {
    const fake: Fake = { log: [], playing: 'p0', context: 'playlist', queue: ['p1', 'p2'], volume: 60 };
    vi.stubGlobal('fetch', fakeSpotify(fake));
    const r = await timeSwitch(fake, 'song1');
    console.log(`playlist, fade: song at the line after ${r.started} ms, done after ${r.total} ms, ${r.requests} requests`);
    expect(fake.playing).toBe('song1');
    // Before LYR-169: 3500 ms to the line, 4950 ms in all, 25 requests
    expect(r.started).toBeLessThanOrEqual(1600);
    expect(r.total).toBeLessThanOrEqual(2500);
    // Nothing is heard switching before the old song has faded out
    const skipSent = r.log.find((l) => l.what === 'POST /me/player/next')!.at - LATENCY;
    const fadeOut = r.log.filter((l) => l.what === 'PUT /me/player/volume').slice(0, 3);
    expect(fadeOut.every((l) => l.at <= skipSent)).toBe(true);
  });

  it('starts a new song with no playlist and no volume control fast', async () => {
    const fake: Fake = { log: [], playing: 'p0', context: null, queue: [], volume: null };
    vi.stubGlobal('fetch', fakeSpotify(fake));
    const r = await timeSwitch(fake, 'song2');
    console.log(`no playlist, no fade: song at the line after ${r.started} ms, done after ${r.total} ms, ${r.requests} requests`);
    expect(fake.playing).toBe('song2');
    // Before: 1200 ms, 8 requests
    expect(r.started).toBeLessThanOrEqual(600);
  });

  it('starts a song prepared while the last answer showed fast', async () => {
    const fake: Fake = { log: [], playing: 'p0', context: 'playlist', queue: ['p1'], volume: 60 };
    vi.stubGlobal('fetch', fakeSpotify(fake));
    const r = await timeSwitch(fake, 'song3', true);
    console.log(`playlist, fade, prepared: song at the line after ${r.started} ms, done after ${r.total} ms, ${r.requests} requests`);
    if (process.env.SPEED_LOG) console.log(r.log.map((l) => `${l.at - r.log[0].at + LATENCY} ${l.what}`).join("\n"));
    expect(fake.playing).toBe('song3');
    // Looked up while the answer showed: no search or LRCLIB request left for Next
    expect(r.log.some((l) => /search|lrclib/.test(l.what))).toBe(false);
    expect(r.started).toBeLessThanOrEqual(1400);
  });

  it('refreshes an expired sign-in once for requests sent together', async () => {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    await AsyncStorage.setItem('@lyricsionary_spotify_auth', JSON.stringify({ accessToken: 'old', refreshToken: 'r1', expiresAt: 0 }));
    const fake: Fake = { log: [], playing: 'p0', context: 'playlist', queue: ['p1'], volume: 60 };
    const spotifyFetch = fakeSpotify(fake);
    let refreshes = 0;
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (!input.includes('accounts.spotify.com')) return spotifyFetch(input, init);
      refreshes++;
      await new Promise((r) => setTimeout(r, LATENCY));
      return new Response(JSON.stringify({ access_token: 'new', refresh_token: 'r2', expires_in: 3600 }), { status: 200 });
    });
    await timeSwitch(fake, 'song4');
    expect(refreshes).toBe(1);
    expect(fake.playing).toBe('song4');
  });
});
