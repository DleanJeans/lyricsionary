import { isSameLanguage } from '../constants/languages';
import type { WordEntry } from '../types';
import { compareMostMissed } from './wordQuiz';
import { frequencyRank, hasVocabTest } from './vocabTest';

/**
 * Words › Top's three lists, and the Top #n pill under a review answer that names one of them (the
 * review's Prioritize Most): the language's frequency list (Common), the words of the saved songs by
 * appearances (Seen) and the saved words answered wrong most (Missed)
 */
export type TopMode = 'common' | 'seen' | 'missed';
export const TOP_MODES: readonly TopMode[] = ['common', 'seen', 'missed'];
export const TOP_MODE_LABELS: Record<TopMode, string> = { common: 'Common', seen: 'Seen', missed: 'Missed' };
export const isTopMode = (v: unknown): v is TopMode => TOP_MODES.includes(v as TopMode);

type Ranked = Pick<WordEntry, 'word' | 'language' | 'quiz'>;

/** Saved words answered wrong at least once, most missed first (how many wrong answers, then their share), then the latest miss */
export function missedWords<T extends Ranked>(words: T[], language?: string): T[] {
  return words
    .filter((w) => (w.quiz?.wrong ?? 0) > 0 && (!language || isSameLanguage(w.language, language)))
    .sort((a, b) => compareMostMissed(a.quiz, b.quiz) || (b.quiz?.lastWrongAt ?? 0) - (a.quiz?.lastWrongAt ?? 0) || a.word.localeCompare(b.word));
}

/** Where a saved word stands among its language's missed words (Top #1 is the most missed), none if never missed */
export function missedRank(entry: Ranked, words: Ranked[]): number | null {
  if (!(entry.quiz?.wrong ?? 0)) return null;
  const key = entry.word.toLowerCase();
  const at = missedWords(words, entry.language).findIndex((w) => w.word.toLowerCase() === key);
  return at < 0 ? null : at + 1;
}

/** A word's place on its language's frequency list, from 1; none off the list or without one */
export function commonRank(entry: Pick<WordEntry, 'word' | 'language' | 'forms'>): number | null {
  const rank = frequencyRank(entry);
  return rank === undefined ? null : rank + 1;
}

/** The language Common lists (it shows one list): the first picked in the language menu that has a frequency list; none under All languages */
export function commonLanguage(selected: string[]): string | null {
  return selected.find(hasVocabTest) ?? null;
}

/**
 * Where a list opened at one of its rows starts: rowsAbove rows above that row, plus the rows loaded
 * since as you scrolled up; 0 (the top) when the row isn't in the list (LYR-152)
 */
export function listStartAbove(index: number, rowsAbove: number, loadedAbove = 0): number {
  return index < 0 ? 0 : Math.max(0, index - rowsAbove - loadedAbove);
}
