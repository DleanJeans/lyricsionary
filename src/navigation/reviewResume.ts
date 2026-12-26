import { useSyncExternalStore } from 'react';
import { createListeners } from '../utils/listeners';

/**
 * A review that stepped aside, hidden, not closed: for a Look Up page, which brings it back once it's
 * left, or for a song opened at the quizzed line, which a "Back to quiz" pill brings it back from
 */
export type ReviewAside = 'lookup' | 'song';

let resume: (() => void) | null = null;
let aside: ReviewAside | null = null;
/** Stepped aside for Look Up, and now behind a book sentence opened from that page (holdReviewForLook) */
let held = false;
const { subscribe, notify } = createListeners();

export function setReviewResume(fn: (() => void) | null, reason: ReviewAside = 'lookup') {
  resume = fn;
  aside = fn ? reason : null;
  held = false;
  notify();
}

/** Forgets the review's resume, if it's still the one set (another review may have set its own since) */
export function clearReviewResume(fn: () => void) {
  if (resume !== fn) return;
  resume = null;
  aside = null;
  held = false;
  notify();
}

/** Brings back the review that stepped aside, if one did (and for the reason, if given); true if one came back */
export function resumeReview(reason?: ReviewAside): boolean {
  if (!resume || (reason && aside !== reason)) return false;
  const fn = resume;
  resume = null;
  aside = null;
  held = false;
  notify();
  fn();
  return true;
}

/**
 * A book sentence is being opened from the Look Up page a review stepped aside for (LYR-407). Leaving that page
 * would bring the review straight back over the reader, so it waits as for a line's song, behind "Back to quiz"
 */
export function holdReviewForLook() {
  if (!resume || aside !== 'lookup') return;
  aside = 'song';
  held = true;
  notify();
}

/** Back from the sentence to that Look Up page: leaving the page brings the review back again */
export function releaseReviewFromLook() {
  if (!resume || !held) return;
  aside = 'lookup';
  held = false;
  notify();
}

/** Why a review is stepped aside right now, or null when none is */
export const useReviewAside = () => useSyncExternalStore(subscribe, () => aside, () => aside);
