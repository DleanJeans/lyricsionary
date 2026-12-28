import { useSyncExternalStore } from 'react';
import { createListeners } from '../utils/listeners';
import type { ReviewItem } from '../utils/reviewQuiz';
import type { TextSource, WordEntry } from '../types';
import { navigationRef } from './navigationRef';
import { clearReviewProgress, type ReviewPast } from '../utils/reviewProgress';
import type { Skill } from '../utils/skills';
import type { LevelTarget } from '../utils/levelReview';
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
  /** Which of All | Songs | Books | Snippets the review is, when it was started as one of them (see reviewSourceOf) */
  source?: TextSource;
  /** Only these words are asked, "more words" and swaps included */
  wordFilter?: (word: WordEntry) => boolean;
  /** 'song': only the opened song's due words; Learn offers to widen it to every due word */
  scope?: 'song';
  dueItems: ReviewItem[];
  startSize?: number;
  /** A review carried on after a reload: how its words answered before the reload went */
  past?: ReviewPast;
  /** A review carried on after a reload: the skills it was set to, when only some were ticked */
  skills?: Skill[];
  /** A review carried on after a reload: the review Back to setup opens (the usual setup, for the words due now), or null with none due */
  setup?: () => ReviewSetup | null;
  dueTotals?: Record<string, number>;
  /** With dueTotals: the words of one language to review, in order; their quizzes are built when it's picked (the launch review) */
  wordsForLanguage?: (language: string) => WordEntry[];
  /** A review carried on after a reload: its words are already the ones to ask, whatever their languages */
  resume?: boolean;
  /** A warm-up (LYR-370): called once its words are asked, or it's cancelled, in place of Review done and the setup */
  onDone?: () => void;
  /** It goes on asking due words until this step of a level is reached (LYR-591) */
  until?: LevelTarget;
  /** Carried on behind the song a reload came back to (LYR-367): Learn keeps showing the song until Quiz is asked for */
  behind?: boolean;
}

let current: HostedReview | null = null;
const { subscribe, notify } = createListeners();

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
export type ReviewSetup = Omit<HostedReview, 'key' | 'shown'>;

export function startReview(review: ReviewSetup, { open = true }: { open?: boolean } = {}) {
  current = { ...review, key: Date.now(), shown: Date.now() };
  resetQuizSongSkip();
  notify();
  if (open) openLearn();
  return current.key;
}

/** Goes back to the review running in Learn, if one is; true if one is */
export function resumeHostedReview(only?: TextSource): boolean {
  if (!current || (only && reviewSourceOf(current) !== only)) return false;
  current = { ...current, shown: Date.now(), behind: false };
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
  clearReviewProgress();
  setQuizSongStatus(null);
  setQuizLockedSong(null);
  notify();
}

/** A song's own due words are Songs'; a review from Words and the like may ask any word */
export const reviewSourceOf = (review: Pick<HostedReview, 'source' | 'scope'>): TextSource =>
  review.source ?? (review.scope === 'song' ? 'songs' : 'all');

export const getHostedReview = () => current;

export const useHostedReview = () => useSyncExternalStore(subscribe, () => current, () => current);

/**
 * Whether a review is running, for screens that only show or hide something for it (Words' strip back to
 * the review). Unlike useHostedReview it doesn't change as the review's quizzes are built or answered, so
 * those screens aren't drawn again while you scroll them (LYR-152)
 */
export const useIsReviewHosted = () => useSyncExternalStore(subscribe, () => current !== null, () => current !== null);
