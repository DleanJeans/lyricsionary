import { useSyncExternalStore } from 'react';
import type { MusicSourceId } from '../utils/musicSources';
import { createListeners } from '../utils/listeners';
import { isSameTrack } from '../utils/syncedLyrics';

/** True when Spotify is already playing this song, e.g. it started when the song opened in Spotify */
export function isQuizSongPlaying(playback: { isPlaying: boolean; trackName: string; artists: string } | null, songName: string, artistName: string): boolean {
  return !!playback?.isPlaying && isSameTrack(songName, artistName, playback.trackName, playback.artists);
}

/** True when Spotify has this song loaded, playing or paused (a listening quiz pauses it), so it needn't restart */
export function isQuizSongLoaded(playback: { trackName: string; artists: string } | null, songName: string, artistName: string): boolean {
  return !!playback && isSameTrack(songName, artistName, playback.trackName, playback.artists);
}

/**
 * Song mode: why the quiz's song couldn't start on Spotify, so Learn's header can show a "Can't play" pill
 * with a way to fix it. 'starting' is the first try as the quiz appears; 'opening' and 'playing' follow
 * a tap on Open Spotify & play (and 'playing' also follows a successful start, and stays until the review ends).
 */
export interface QuizSongStatus {
  songName: string;
  artistName: string;
  state: 'starting' | 'signed-out' | 'no-device' | 'not-found' | 'premium' | 'opening' | 'playing';
  /** The track's Spotify URI, once it was found */
  uri?: string;
}

let current: QuizSongStatus | null = null;
/** "Quiz without the song": no pill until the next review starts */
let skipped = false;
const { subscribe, notify } = createListeners();

/** The pill's look for a state: busy ones spin, "playing" is green, the rest warn */
export function pillForState(state: QuizSongStatus['state'], paused = false): { label: string; tone: 'busy' | 'ok' | 'warn' | 'disconnected'; busy: boolean } {
  if (state === 'starting') return { label: 'Starting song…', tone: 'busy', busy: true };
  if (state === 'opening') return { label: 'Opening', tone: 'busy', busy: true };
  if (state === 'playing' && paused) return { label: 'Paused', tone: 'disconnected', busy: false };
  if (state === 'playing') return { label: 'Playing', tone: 'ok', busy: false };
  if (state === 'signed-out') return { label: 'Connect to autoplay', tone: 'disconnected', busy: false };
  return { label: "Can't play", tone: 'warn', busy: false };
}

/** What the pill says when tapped, by what plays songs */
export function pillReason(source: MusicSourceId, { state, songName, artistName }: QuizSongStatus): { title: string; why: string } {
  const cant = `${songName} can't play`;
  const by = `${songName}${artistName ? ` by ${artistName}` : ''}`;
  if (source === 'phone') {
    if (state === 'signed-out') return { title: "Phone's player isn't allowed yet", why: "Allow it in the sidebar's Songs tab and Lyricsionary plays each quiz's song for you." };
    if (state === 'not-found') return { title: cant, why: `The music app didn't start ${by} when asked. Open it on the song, or play it there yourself.` };
    return { title: cant, why: 'No music app is open on this phone. Open one and Lyricsionary starts the song.' };
  }
  if (source === 'youtube') return state === 'not-found' ? { title: 'No video yet', why: `Pick a YouTube video for ${by}. It is saved with the song.` } : { title: cant, why: "The song's video isn't on screen." };
  if (state === 'signed-out') return { title: "Spotify isn't connected", why: "Connect it and Lyricsionary plays each quiz's song for you." };
  if (state === 'not-found') return { title: `${songName} isn't on Spotify`, why: `Spotify has no match for ${by}. Search for it there and play it yourself.` };
  if (state === 'premium') return { title: cant, why: 'Spotify only lets apps start songs with Spotify Premium.' };
  return { title: cant, why: "Spotify isn't open on any device. Open it and Lyricsionary starts the song when you come back." };
}

export function setQuizSongStatus(status: QuizSongStatus | null) {
  if (status && skipped && status.state !== 'opening' && status.state !== 'playing') status = null;
  if (status === current) return;
  current = status;
  notify();
}

export const getQuizSongStatus = () => current;

/** Hides the pill for the rest of this review */
export function skipQuizSong() {
  skipped = true;
  setQuizSongStatus(null);
}

/** A new review shows the pill again when its songs can't play */
export function resetQuizSongSkip() {
  skipped = false;
}

export const useQuizSongStatus = () => useSyncExternalStore(subscribe, () => current, () => current);

/** What a tap on the Playing/Paused pill asks Spotify to do */
export const pillTapAction = (paused: boolean): 'pause' | 'resume' => (paused ? 'resume' : 'pause');
