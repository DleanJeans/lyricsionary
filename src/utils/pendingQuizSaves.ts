import type { WordEntry } from '../types';
import { afterPaint } from './afterPaint';

/**
 * Quiz answers not saved to their word yet: a quiz saves its answer a while after it's drawn (or when it's
 * left), so Look up, the app going to the background and a reload save them first
 */
export const pendingQuizSaves = new Set<() => Promise<unknown> | void>();

/** Saves every answer still waiting; resolves once they're in the store, e.g. before a reload writes storage out */
export function flushPendingQuizSaves(): Promise<void> {
  const saving = [...pendingQuizSaves].map((run) => run());
  return Promise.all(saving.map((p) => Promise.resolve(p).catch(() => {}))).then(() => {});
}

/**
 * Saves an answer once its result is on screen (LYR-513): saving changes the word for every screen, and drawing them all
 * again held the result back. Saved sooner if the app is left first.
 */
export function saveAfterPaint(save: () => Promise<unknown> | void): void {
  const run = () => {
    if (pendingQuizSaves.delete(run)) return save();
  };
  pendingQuizSaves.add(run);
  void afterPaint(run);
}

/** Whether the word already has this very answer: another device that held the same review saved it (LYR-682) */
export const hasAnswerAt = (word: Pick<WordEntry, 'history'>, at: number | undefined): boolean =>
  at !== undefined && !!word.history?.some((e) => e.at === at && typeof e.correct === 'boolean' && !e.retry);

/** Whether the word's history already has the answer given at `answeredAt` (a quiz answer is saved a while after it's given) */
export function answerReachedWord(word: Pick<WordEntry, 'history'>, answeredAt: number | null | undefined): boolean {
  // Not known (kept before answers had a time): taken as saved, so it's never saved twice
  if (typeof answeredAt !== 'number') return true;
  return !!word.history?.some((e) => typeof e.correct === 'boolean' && !e.retry && e.at >= answeredAt);
}
