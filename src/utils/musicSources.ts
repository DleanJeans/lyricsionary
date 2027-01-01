/** What plays the songs: picked in the sidebar's Songs tab (LYR-164) */
export type MusicSourceId = 'spotify' | 'phone' | 'youtube';

export interface MusicSourceInfo {
  id: MusicSourceId;
  name: string;
  /** Under its name in the sidebar */
  detail: string;
  /** Songs can be put in its queue */
  queue: boolean;
  /** One song can be set to repeat */
  repeat: boolean;
  /** The user's playlists can be listed */
  playlists: boolean;
  /** A single line can be played for a listening quiz or dictation, without the screen giving it away */
  listening: boolean;
}

export const MUSIC_SOURCES: Record<MusicSourceId, MusicSourceInfo> = {
  spotify: { id: 'spotify', name: 'Spotify', detail: 'Any device', queue: true, repeat: true, playlists: true, listening: true },
  // Android gives no way to queue or repeat in another app
  phone: { id: 'phone', name: "Phone's player", detail: 'Any app on this phone', queue: false, repeat: false, playlists: false, listening: true },
  // The video has to stay in view, and lyric videos show the words
  youtube: { id: 'youtube', name: 'YouTube', detail: 'Video, no sign-in', queue: false, repeat: true, playlists: false, listening: false },
};

export const MUSIC_SOURCE_IDS: MusicSourceId[] = ['spotify', 'phone', 'youtube'];

export const isMusicSource = (v: unknown): v is MusicSourceId => MUSIC_SOURCE_IDS.includes(v as MusicSourceId);

interface MusicState {
  musicSource: MusicSourceId;
  spotifyConnected: boolean;
  phonePlayerAllowed: boolean;
}

/** The picked source can play: signed in to Spotify, or let in by Android. YouTube needs nothing */
export const musicReady = (s: MusicState): boolean =>
  s.musicSource === 'spotify' ? s.spotifyConnected : s.musicSource === 'phone' ? s.phonePlayerAllowed : true;

/** Lines can be played on their own, so quizzes can ask them by ear */
export const canPlayLinesByEar = (s: MusicState): boolean => musicReady(s) && MUSIC_SOURCES[s.musicSource].listening;

/** Where a song plays, as in "Playing on Spotify" */
export const playingOn = (source: MusicSourceInfo, appName?: string) => (source.id === 'phone' ? appName || 'this phone' : source.name);

/** What a source is playing. Times are the song's own, as in its synced lyrics */
export interface MusicPlayback {
  isPlaying: boolean;
  progressMs: number;
  /** 0 when the player doesn't say */
  durationMs: number;
  trackName: string;
  artists: string;
  /** The playing track's Spotify URI; empty on the other sources */
  trackUri: string;
  /** The playing track's own cover, when the source gives one (Spotify) */
  coverUrl?: string;
  /** Whether the track repeats, its playlist, or nothing */
  repeat: 'off' | 'track' | 'context';
  /** The playlist, album or other context the track plays from, or null when it plays on its own */
  contextType: string | null;
  /** When progressMs was read, to move it along between polls */
  readAt: number;
  /** The app playing it, e.g. "YouTube Music", with Phone's player */
  appName?: string;
}

/** The moment of the song at a point of its progress bar */
export const seekTarget = (x: number, width: number, durationMs: number): number => Math.round(Math.max(0, Math.min(1, x / Math.max(1, width))) * durationMs);

/** Why a source couldn't do what was asked; the message is shown as it is */
export class MusicError extends Error {
  constructor(
    readonly kind: 'not-allowed' | 'no-player' | 'not-found' | 'failed',
    message: string
  ) {
    super(message);
  }
}

/** Phone's player: YouTube's app names a video "Artist - Song" by its channel, and "- Topic" channels are the artist */
export function phoneTrackNames(packageName: string, title: string, artist: string): { trackName: string; artists: string } {
  const artists = artist.replace(/\s+-\s+Topic$/i, '');
  if (packageName !== 'com.google.android.youtube') return { trackName: title, artists };
  const [, by, name] = /^(.+?)\s+[-–—]\s+(.+)$/.exec(title) ?? [];
  // The channel stays in, for a video named "Song - live" by the artist's own channel
  return by ? { trackName: name, artists: `${by}, ${artists}` } : { trackName: title, artists };
}
