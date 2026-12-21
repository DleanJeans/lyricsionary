import { useSyncExternalStore } from 'react';
import { buildReviewItems, type ReviewItem } from '../utils/reviewQuiz';
import type { ReviewSong } from '../utils/reviewQuiz';
import type { WordEntry } from '../types';
import { navigationRef } from './navigationRef';
import { clearReviewProgress, type ReviewPast } from '../utils/reviewProgress';
import type { Skill } from '../utils/skills';
import { setQuizLockedSong } from '../utils/quizSongLock';
import { resetQuizSongSkip, setQuizSongStatus } from '../services/quizSongStatus';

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
  /** A review carried on after a reload: how its words answered before the reload went */
  past?: ReviewPast;
  /** A review carried on after a reload: the skills it was set to, when only some were ticked */
  skills?: Skill[];
  /** A review carried on after a reload: the review Back to setup opens (the usual setup, for the words due now), or null with none due */
  setup?: () => Omit<HostedReview, 'key' | 'shown'> | null;
  dueTotals?: Record<string, number>;
  /** With dueTotals: the words of one language to review, in order; their quizzes are built when it's picked (the launch review) */
  wordsForLanguage?: (language: string) => WordEntry[];
  /** A review carried on after a reload: its words are already the ones to ask, whatever their languages */
  resume?: boolean;
  /** While the rest of the quizzes are built after the first ones show */
  building?: { done: number; total: number };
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

/**
 * Starts a review in Learn's Quiz mode, and goes to Learn; returns its key. `open: false` stays on the
 * screen that's showing (a review taken over from another device, LYR-204): Learn shows it when it's open,
 * and the other screens' strip leads back to it
 */
export function startReview(review: Omit<HostedReview, 'key' | 'shown'>, { open = true }: { open?: boolean } = {}) {
  current = { ...review, key: Date.now(), shown: Date.now() };
  resetQuizSongSkip();
  notify();
  if (open) openLearn();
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

/** Builds the quizzes of the words after the first ones a few at a time, so the screen stays responsive, and adds them to the review as they're ready */
export function buildRestInBackground(key: number, rest: WordEntry[], words: WordEntry[], songs: ReviewSong[]) {
  if (!rest.length) return;
  const CHUNK = 10;
  let done = 0;
  updateReview(key, () => ({ building: { done: 0, total: rest.length } }));
  const step = () => {
    if (!current || current.key !== key) return;
    const chunk = rest.slice(done, done + CHUNK);
    const items = buildReviewItems(chunk, words, undefined, undefined, songs);
    done += chunk.length;
    updateReview(key, (r) => ({ dueItems: [...r.dueItems, ...items], building: done >= rest.length ? undefined : { done, total: rest.length } }));
    if (done < rest.length) setTimeout(step, 30);
  };
  setTimeout(step, 600);
}

export function endReview() {
  if (!current) return;
  current = null;
  clearReviewProgress();
  setQuizSongStatus(null);
  setQuizLockedSong(null);
  notify();
}

export const getHostedReview = () => current;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useHostedReview = () => useSyncExternalStore(subscribe, () => current, () => current);

/**
 * Whether a review is running, for screens that only show or hide something for it (Words' strip back to
 * the review). Unlike useHostedReview it doesn't change as the review's quizzes are built or answered, so
 * those screens aren't drawn again while you scroll them (LYR-152)
 */
export const useIsReviewHosted = () => useSyncExternalStore(subscribe, () => current !== null, () => current !== null);
