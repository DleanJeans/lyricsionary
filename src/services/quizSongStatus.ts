import { useSyncExternalStore } from 'react';

/**
 * Song mode: why the quiz's song couldn't start on Spotify, so Learn's header can show a "No song" pill
 * with a way to fix it. 'opening' and 'playing' follow a tap on Open Spotify & play.
 */
export interface QuizSongStatus {
  songName: string;
  artistName: string;
  state: 'no-device' | 'not-found' | 'premium' | 'opening' | 'playing';
  /** The track's Spotify URI, once it was found */
  uri?: string;
}

let current: QuizSongStatus | null = null;
/** "Quiz without the song": no pill until the next review starts */
let skipped = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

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

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useQuizSongStatus = () => useSyncExternalStore(subscribe, () => current, () => current);
