import type { WordEntry } from '../types';
import { createListeners } from './listeners';

/**
 * Points an answer gave or took, told by the store and the quizzes and heard by services/levelUps, which celebrates a
 * new CEFR level (LYR-580). What's set by hand, tested or synced is never told, so it never celebrates.
 */
export interface EarnedPoints {
  /** The words as they were */
  before: WordEntry[];
  /** The words as the answer makes them, when it's saved only later */
  after?: WordEntry[];
  /** From a quiz beside a review, not one of its questions: it doesn't wait for Review done */
  apart?: boolean;
}

const earned = createListeners<EarnedPoints>();
export const onPointsEarned = earned.subscribe;
export const pointsEarned = earned.notify;

const undone = createListeners<string>();
/** "Don't count" on a word's answer: the level it reached is taken back too */
export const onAnswerUndone = undone.subscribe;
export const answerUndone = undone.notify;

let heldUntil = 0;
/** A 100% celebration plays until then, so a new level waits for it */
export const holdLevelUps = (until: number) => {
  heldUntil = Math.max(heldUntil, until);
};
export const levelUpsHeldUntil = () => heldUntil;

interface Round {
  /** The languages it asks */
  languages: Set<string>;
  /** Whether its questions are on screen, not behind a song or another screen */
  shown: () => boolean;
}
let round: Round | null = null;
/** How long a round that ended still counts as running: its last answer is saved as its question goes */
const ROUND_END_MS = 3000;

const ended = createListeners();
/** A round is over, or was left before Review done: what waited for it is shown if Review done didn't */
export const onReviewRoundEnd = ended.subscribe;

/** A review's levels wait for Review done while its questions are on screen. Returns the end of the round */
export function holdLevelsForReview(next: Round): () => void {
  round = next;
  return () => {
    setTimeout(() => {
      if (round === next) round = null;
      ended.notify();
    }, ROUND_END_MS);
  };
}

let doneShows: ((key: string) => boolean) | null = null;

/**
 * Review done is open and about to celebrate its languages' levels, however long a slow phone takes to get there: past
 * ROUND_END_MS the banner played first, and the same level again on its graph. Returns the end, once it has counted them.
 */
export function holdLevelsForReviewDone(shows: (key: string) => boolean): () => void {
  doneShows = shows;
  let over = false;
  return () => {
    if (over) return;
    over = true;
    if (doneShows === shows) doneShows = null;
    ended.notify();
  };
}
/** Whether what an answer reached in the language is shown on Review done instead of now */
export const waitsForReviewDone = (key: string) => (!!round && round.languages.has(key) && round.shown()) || !!doneShows?.(key);
