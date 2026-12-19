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

/** Narrowest a Top column gets: Common, Seen and Missed sit side by side once the list fits three of these */
export const TOP_COLUMN_MIN_WIDTH = 190;
/** Narrowest an Unsaved card gets, and the most cards side by side */
export const UNSAVED_CARD_MIN_WIDTH = 260;
export const UNSAVED_MAX_COLUMNS = 5;
/** The Word Details panel beside the list on wide screens (WordsScreen's lookupPanel) */
export const WORDS_LOOKUP_PANEL_WIDTH = 440;

/**
 * How wide Words' list area is: the window less the screen's padding, the sidebar on wide screens and
 * the Word Details panel while it's open. Worked out from the window, so the first draw already has the
 * right layout (a measured width would draw the one-tab layout first, then the columns)
 */
export function wordsListWidth(windowWidth: number, { wide, sidebarWidth, panelOpen }: { wide: boolean; sidebarWidth: number; panelOpen: boolean }): number {
  const padding = 16 + 16 + (wide ? sidebarWidth : 0);
  return Math.max(0, windowWidth - padding - (wide && panelOpen ? WORDS_LOOKUP_PANEL_WIDTH : 0));
}

/** Top shows Common, Seen and Missed as three columns at once when the list is wide enough for them */
export function topShowsColumns(listWidth: number): boolean {
  return listWidth >= TOP_MODES.length * TOP_COLUMN_MIN_WIDTH;
}

/** How many Unsaved cards fit side by side: 1 on a phone, up to UNSAVED_MAX_COLUMNS on a wide screen */
export function unsavedColumns(listWidth: number): number {
  return Math.max(1, Math.min(UNSAVED_MAX_COLUMNS, Math.floor(listWidth / UNSAVED_CARD_MIN_WIDTH)));
}

/** How Top's three columns share the width (fractions that add up to 1), equal until a divider is dragged */
export const TOP_COLUMN_SHARES_DEFAULT: readonly number[] = [1 / 3, 1 / 3, 1 / 3];
export const isTopColumnShares = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === TOP_MODES.length && v.every((x) => typeof x === 'number' && isFinite(x) && x > 0) &&
  Math.abs(v.reduce((a: number, b: number) => a + b, 0) - 1) < 0.01;

/**
 * Dragging the divider after column `divider` by dx pixels: that column and the next trade width, the
 * others stay put, and neither gets narrower than TOP_COLUMN_MIN_WIDTH (or its share of a narrow list)
 */
export function resizeTopColumns(shares: readonly number[], divider: number, dx: number, totalWidth: number): number[] {
  if (totalWidth <= 0) return [...shares];
  const pair = shares[divider] + shares[divider + 1];
  const min = Math.min(TOP_COLUMN_MIN_WIDTH / totalWidth, pair / 2);
  const left = Math.max(min, Math.min(pair - min, shares[divider] + dx / totalWidth));
  const next = [...shares];
  next[divider] = left;
  next[divider + 1] = pair - left;
  return next;
}
