import { useSyncExternalStore } from 'react';

/**
 * The song of the quiz question being asked, locked until it's answered so the lyrics can't be read
 * for the answer: Learn's Song button is off while that song is shown, and Songs won't open it
 */
let lockedSongId: string | null = null;
const listeners = new Set<() => void>();

/** The song to lock for a review's status: only while a question is asked and not yet answered */
export function lockedSongFor(status: { hasItem: boolean; finished: boolean; answered?: boolean }, songId: string | undefined): string | null {
  return status.hasItem && !status.finished && !status.answered && songId ? songId : null;
}

export function setQuizLockedSong(id: string | null) {
  if (lockedSongId === id) return;
  lockedSongId = id;
  listeners.forEach((l) => l());
}

export const getQuizLockedSong = () => lockedSongId;

/** Whether Learn's Song button (or opening it from Songs) is blocked for this song */
export const isQuizSongLocked = (songId: string | undefined | null) => !!songId && songId === lockedSongId;

export const subscribeQuizLockedSong = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useQuizLockedSong = () => useSyncExternalStore(subscribeQuizLockedSong, () => lockedSongId, () => lockedSongId);


/** The Song button is locked only while a review question hides its song: never in the line-by-line quiz, which has no review to lock it */
export const songButtonLocked = (lockedId: string | null, songId: string | undefined | null, reviewRunning: boolean) =>
  reviewRunning && !!songId && songId === lockedId;

/**
 * Whether a song showing in Learn while a review runs means "a song opened from elsewhere" (so Song mode).
 * The first song to show up isn't: after a reload carries a review on, the saved songs finish loading
 * under it, and the review must stay on screen.
 */
export function songOpenedMidReview(seen: string | undefined, now: string | undefined, drivenByReview: string | undefined): boolean {
  return seen !== undefined && !!now && now !== seen && now !== drivenByReview;
}
