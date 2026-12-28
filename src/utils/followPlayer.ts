import type { Song } from '../types';
import type { MusicSourceId } from './musicSources';
import { isSameTrack } from './syncedLyrics';

/** Follow Spotify (LYR-612): Learn opens each song as the player moves to it. Off until switched on */
export const FOLLOW_PLAYER_KEY = '@lyricsionary_follow_player';

/** YouTube only plays the song already open in Learn, so there's nothing to follow */
export const canFollowPlayer = (source: MusicSourceId) => source !== 'youtube';

export const followLabel = (source: MusicSourceId) => (source === 'phone' ? 'Follow the player' : 'Follow Spotify');

/** How long after a song is picked by hand the track playing then leaves it open */
export const PICKED_MS = 5000;

/** The last track followed. Not `done` while it has no saved song, so saving one opens it */
export interface Followed {
  key: string;
  done: boolean;
}

/**
 * What following does about the track playing: the saved song to open, if any. Only another track opens
 * one, so a song picked by hand stays until the player moves on. `picked`: a song was just opened by hand.
 */
export function followTrack(
  seen: Followed | null,
  track: { trackName: string; artists: string },
  songs: Song[],
  openSong: Song | undefined,
  picked: boolean,
): { seen: Followed; open: Song | null; unsaved: boolean } {
  const key = `${track.trackName}\n${track.artists}`;
  const isPlaying = (song: Song) => isSameTrack(song.songName, song.artistName ?? '', track.trackName, track.artists);
  // The open song first: it may be saved twice
  const saved = openSong && isPlaying(openSong) ? openSong : songs.find(isPlaying);
  const followed = seen?.key === key && seen.done;
  if (followed || picked || (saved && saved === openSong)) return { seen: { key, done: true }, open: null, unsaved: !saved };
  return { seen: { key, done: !!saved }, open: saved ?? null, unsaved: !saved };
}
