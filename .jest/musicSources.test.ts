import { readFileSync } from 'fs';
import { join } from 'path';
import { canPlayLinesByEar, isMusicSource, MUSIC_SOURCES, musicReady, phoneTrackNames, playingOn } from '../src/utils/musicSources';
import { pillReason } from '../src/services/quizSongStatus';
import { showsSpotifyBar, spotifyMenuStatus } from '../src/utils/spotifyMenu';
import { musicNeedsText } from '../src/utils/spotifyRows';
import { isSameTrack } from '../src/utils/syncedLyrics';

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');
const off = { spotifyConnected: false, phonePlayerAllowed: false };

// LYR-164: Spotify, the phone's own player or YouTube plays the songs
describe('music sources', () => {
  it('are ready once signed in, let in by Android, or right away on YouTube', () => {
    expect(musicReady({ ...off, musicSource: 'spotify' })).toBe(false);
    expect(musicReady({ ...off, spotifyConnected: true, musicSource: 'spotify' })).toBe(true);
    expect(musicReady({ ...off, spotifyConnected: true, musicSource: 'phone' })).toBe(false);
    expect(musicReady({ ...off, phonePlayerAllowed: true, musicSource: 'phone' })).toBe(true);
    expect(musicReady({ ...off, musicSource: 'youtube' })).toBe(true);
  });

  it('ask lines by ear on Spotify and the phone, not on YouTube, whose video shows', () => {
    expect(canPlayLinesByEar({ ...off, spotifyConnected: true, musicSource: 'spotify' })).toBe(true);
    expect(canPlayLinesByEar({ ...off, phonePlayerAllowed: true, musicSource: 'phone' })).toBe(true);
    expect(canPlayLinesByEar({ ...off, musicSource: 'youtube' })).toBe(false);
  });

  it('drop a saved source that no longer exists', () => {
    expect(isMusicSource('phone')).toBe(true);
    expect(isMusicSource('tidal')).toBe(false);
    expect(isMusicSource(null)).toBe(false);
    expect(isMusicSource('toString')).toBe(false);
  });

  it('name where the song plays', () => {
    expect(playingOn(MUSIC_SOURCES.spotify)).toBe('Spotify');
    expect(playingOn(MUSIC_SOURCES.phone, 'YouTube Music')).toBe('YouTube Music');
    expect(playingOn(MUSIC_SOURCES.phone)).toBe('this phone');
    const sync = { timings: 'none' as const, isThisSong: true, isPlaying: true, queued: false, error: null };
    expect(spotifyMenuStatus(sync, 'YouTube Music')).toBe('Playing on YouTube Music, no synced lyrics');
    expect(showsSpotifyBar({ timings: 'ready', isThisSong: true })).toBe(true);
  });

  it('say what the picked one needs', () => {
    expect(musicNeedsText('spotify')).toMatch(/Connect Spotify/);
    expect(musicNeedsText('phone')).toMatch(/notification access/);
    const song = { songName: 'La mer', artistName: 'A', state: 'not-found' as const };
    expect(pillReason('spotify', song).title).toBe("La mer isn't on Spotify");
    expect(pillReason('youtube', song).title).toBe('No video yet');
    expect(pillReason('phone', { ...song, state: 'signed-out' }).why).toMatch(/Songs tab/);
  });

  it("read YouTube's app, which names a video by artist and song", () => {
    const yt = 'com.google.android.youtube';
    const video = phoneTrackNames(yt, 'Les Amarres - La Nuit claire (Official Video)', 'LesAmarresVEVO');
    expect(isSameTrack('La Nuit claire', 'Les Amarres', video.trackName, video.artists)).toBe(true);
    expect(phoneTrackNames(yt, 'La Nuit claire', 'Les Amarres - Topic')).toEqual({ trackName: 'La Nuit claire', artists: 'Les Amarres' });
    // Music apps keep a song's own dash
    expect(phoneTrackNames('com.apple.android.music', 'Un - Deux', 'B')).toEqual({ trackName: 'Un - Deux', artists: 'B' });
  });

  it('screens and quizzes play through the shared layer, not Spotify alone', () => {
    for (const file of ['src/screens/LearnScreen.tsx', 'src/screens/SongsScreen.tsx', 'src/components/ReviewSession.tsx', 'src/components/LineQuizMode.tsx', 'src/components/PlayLineButton.tsx', 'src/components/SpotifyNowPlaying.tsx'])
      expect(read(file)).not.toMatch(/getSpotifyPlayback|pauseSpotify|resumeSpotify|seekSpotify|s\.spotifyConnected/);
  });

  it('hide what a source cannot do', () => {
    const bar = read('src/components/SpotifyBar.tsx');
    expect(bar).toContain('{source.repeat && <TogglePill');
    expect(bar).toContain('onDictation && source.listening &&');
    expect(read('src/components/SpotifyMenu.tsx')).toContain('{source.queue && <SpotifyButton');
  });
});

describe("Phone's player module", () => {
  const kotlin = read('modules/phone-player/android/src/main/java/com/dleanjeans/phoneplayer/PhonePlayer.kt');
  const js = read('src/services/phonePlayer.ts');

  it("uses the app's own notification listener, the one the build registers", () => {
    const listener = /serviceName = '([^']+)'/.exec(read('plugins/withNotificationListener.js'))![1];
    expect(kotlin).toContain(`LISTENER = "${listener}"`);
  });

  it('has every function the app calls, under the name it looks for', () => {
    const module = read('modules/phone-player/android/src/main/java/com/dleanjeans/phoneplayer/PhonePlayerModule.kt');
    expect(js).toContain("requireOptionalNativeModule<PhonePlayerModule>('PhonePlayer')");
    expect(module).toContain('Name("PhonePlayer")');
    for (const [, name] of js.split('interface PhonePlayerModule {')[1].split('}')[0].matchAll(/(\w+)\(/g)) expect(module).toContain(`AsyncFunction("${name}")`);
  });
});
