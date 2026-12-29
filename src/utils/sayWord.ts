import type { WordEntry } from '../types';
import { SAY_LINE_TYPE, restsIn, type SayLineWord } from './sayLine';
import { BONUS_SAY_POINTS, isSpeakingOn, SAY_IT_TYPE, scoreLevel, toppedUpSay, wordScore } from './skills';
import { lineAnswerChanges } from './wordQuiz';

/**
 * Saying a word from Word Details (LYR-375) earns what saying it in a whole line does (sayLineEarn):
 * the word's next Speaking quiz type, Say the word first, and nothing while Speaking rests or is full.
 * These are the changes to the saved word, and the quiz type ticked off, for its history.
 * `bonus`: said on its own after a review answer (Say another word), which is worth the bonus say's points (LYR-627).
 */
export function wordSaidChanges(entry: WordEntry, now: number, bonus = false) {
  let changes = lineAnswerChanges(entry, SAY_LINE_TYPE, true, now);
  if (bonus) {
    const topped = toppedUpSay(entry, { ...entry, ...changes }, BONUS_SAY_POINTS, now);
    changes = { ...changes, ...topped, masteryLevel: scoreLevel(wordScore({ ...entry, ...changes, ...topped })) };
  }
  const type =
    Object.entries(changes.quizTypes ?? {}).find(([id, r]) => r.correct && !entry.quizTypes?.[id]?.correct)?.[0] ?? SAY_IT_TYPE;
  return { changes, type };
}

/** The sheet's line under the mic while it isn't listening: why this try earns nothing, else how to start */
export function sayWordIdle(
  earned: boolean,
  saved: boolean,
  language: string,
  earn: Pick<SayLineWord, 'earn' | 'restsUntil'>,
  now: number
): string {
  if (earned) return 'Tap the mic to practice again';
  if (!isSpeakingOn(language)) return `Speaking is off for ${language}, so this is practice.`;
  if (!saved) return 'Save the word to earn Speaking points.';
  if (earn.earn === 'resting' && earn.restsUntil) return `Speaking is resting. Points again ${restsIn(earn.restsUntil, now)}.`;
  if (earn.earn === 'full') return 'Speaking is full. Practice as much as you like.';
  return 'Tap the mic and say it';
}
