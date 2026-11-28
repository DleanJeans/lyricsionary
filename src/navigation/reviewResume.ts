import { useSyncExternalStore } from 'react';

/**
 * A review that stepped aside, hidden, not closed: for a Look Up page, which brings it back once it's
 * left, or for a song opened at the quizzed line, which a "Back to quiz" pill brings it back from
 */
export type ReviewAside = 'lookup' | 'song';

let resume: (() => void) | null = null;
let aside: ReviewAside | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function setReviewResume(fn: (() => void) | null, reason: ReviewAside = 'lookup') {
  resume = fn;
  aside = fn ? reason : null;
  notify();
}

/** Forgets the review's resume, if it's still the one set (another review may have set its own since) */
export function clearReviewResume(fn: () => void) {
  if (resume !== fn) return;
  resume = null;
  aside = null;
  notify();
}

/** Brings back the review that stepped aside, if one did (and for the reason, if given); true if one came back */
export function resumeReview(reason?: ReviewAside): boolean {
  if (!resume || (reason && aside !== reason)) return false;
  const fn = resume;
  resume = null;
  aside = null;
  notify();
  fn();
  return true;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Why a review is stepped aside right now, or null when none is */
export const useReviewAside = () => useSyncExternalStore(subscribe, () => aside, () => aside);
