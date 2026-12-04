import { useSyncExternalStore } from 'react';
import type { ReviewItem } from '../utils/reviewQuiz';
import { navigationRef } from './navigationRef';

/**
 * The review running in Learn's Quiz mode. Every review (the launch review, Words, Songs, a song's own
 * due words) opens there, in place of the lyrics, instead of in a dialog.
 */
export interface HostedReview {
  /** New for each review started, so Learn knows to switch to Quiz mode */
  key: number;
  /** New each time the review is started or come back to, so Learn switches to Quiz mode */
  shown: number;
  /** 'song': only the opened song's due words; Learn offers to widen it to every due word */
  scope?: 'song';
  dueItems: ReviewItem[];
  startSize?: number;
  dueTotals?: Record<string, number>;
  buildForLanguage?: (language: string) => ReviewItem[];
}

let current: HostedReview | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function openLearn() {
  if (!navigationRef.isReady()) return;
  const nav = navigationRef as any;
  if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: 'Learn' });
  else nav.navigate('Learn');
}

/** Starts a review in Learn's Quiz mode, and goes to Learn; returns its key */
export function startReview(review: Omit<HostedReview, 'key' | 'shown'>) {
  current = { ...review, key: Date.now(), shown: Date.now() };
  notify();
  openLearn();
  return current.key;
}

/** Goes back to the review running in Learn, if one is; true if one is */
export function resumeHostedReview(): boolean {
  if (!current) return false;
  current = { ...current, shown: Date.now() };
  notify();
  openLearn();
  return true;
}

/** Changes the running review's words (e.g. adds the rest once they're built), if it's still the one with this key */
export function updateReview(key: number, change: (review: HostedReview) => Partial<HostedReview>) {
  if (!current || current.key !== key) return;
  current = { ...current, ...change(current) };
  notify();
}

export function endReview() {
  if (!current) return;
  current = null;
  notify();
}

export const getHostedReview = () => current;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useHostedReview = () => useSyncExternalStore(subscribe, () => current, () => current);
