import { SPLIT_MIN_LEFT, SPLIT_MIN_RIGHT } from './splitWidth';
import type { MasteryLevel } from '../types';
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

/** Where Common's ranges end before the quiz is answered: 1-50, 50-100, 100-200, 200-500, 500-1,000, ... (LYR-189) */
const COMMON_RANGE_ENDS = [50, 100, 200, 500, 1000, 2000, 5000, 10000];

/**
 * The range a word's place on the frequency list falls in, as the Top #n pill shows it before the quiz is
 * answered: the exact place would give the answer away. Ranges roughly double (1-2-5), so even the narrowest
 * holds 50 words; past 10,000 they run in steps of 5,000.
 */
export function commonRange(rank: number): { from: number; to: number } {
  let from = 1;
  for (const end of COMMON_RANGE_ENDS) {
    if (rank <= end) return { from, to: end };
    from = end;
  }
  const to = Math.ceil(rank / 5000) * 5000;
  return { from: to - 5000, to };
}

const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** "Top #50-100 common", the pill's text for a Common rank before the quiz is answered */
export function commonRangeLabel(rank: number): string {
  const { from, to } = commonRange(rank);
  return `Top #${thousands(from)}-${thousands(to)} common`;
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
/** Unsaved draws as one-line table rows, like Saved on a wide screen, from this list width */
export const UNSAVED_TABLE_MIN_WIDTH = 600;
/** The Word Editor beside the list on wide screens (WordsScreen's lookupPanel), at its full width */
export const WORDS_LOOKUP_PANEL_WIDTH = 440;

/** Whether the list and a full Word Editor don't both fit beside the expanded sidebar, which then collapses */
export function wordsNeedsSidebarRoom(windowWidth: number, expandedSidebarWidth: number): boolean {
  return windowWidth - 32 - expandedSidebarWidth - WORDS_LOOKUP_PANEL_WIDTH < SPLIT_MIN_LEFT;
}

/** The Word Editor's width: narrower when the list would get too thin even with the sidebar collapsed */
export function wordsPanelWidth(windowWidth: number, sidebarWidth: number): number {
  return Math.max(SPLIT_MIN_RIGHT, Math.min(WORDS_LOOKUP_PANEL_WIDTH, windowWidth - 32 - sidebarWidth - SPLIT_MIN_LEFT));
}

/**
 * How wide Words' list area is: the window less the screen's padding, the sidebar on wide screens and
 * the Word Editor while it's open. Worked out from the window, so the first draw already has the
 * right layout (a measured width would draw the one-tab layout first, then the columns)
 */
export function wordsListWidth(windowWidth: number, { wide, sidebarWidth, panelOpen }: { wide: boolean; sidebarWidth: number; panelOpen: boolean }): number {
  const padding = 16 + 16 + (wide ? sidebarWidth : 0);
  return Math.max(0, windowWidth - padding - (wide && panelOpen ? wordsPanelWidth(windowWidth, sidebarWidth) : 0));
}

/** Top's columns: Common, Seen and Missed, then Unsaved as a fourth when there's room for it */
export type TopColumn = TopMode | 'unsaved';
export const TOP_COLUMN_LABELS: Record<TopColumn, string> = { ...TOP_MODE_LABELS, unsaved: 'Unsaved' };

/**
 * How many lists Top shows side by side: four (with Unsaved) when each gets TOP_COLUMN_MIN_WIDTH, three
 * when only Common, Seen and Missed fit, else one at a time with the sub-tabs
 */
export function topColumnCount(listWidth: number): 1 | 3 | 4 {
  if (listWidth >= 4 * TOP_COLUMN_MIN_WIDTH) return 4;
  return listWidth >= TOP_MODES.length * TOP_COLUMN_MIN_WIDTH ? 3 : 1;
}

/** The columns Top shows for a column count: Common, Seen, Missed, and Unsaved last when there are four */
export function topColumnsFor(count: 3 | 4): TopColumn[] {
  return count === 4 ? [...TOP_MODES, 'unsaved'] : [...TOP_MODES];
}

/** Top shows its lists as columns at once when the list is wide enough for at least three */
export function topShowsColumns(listWidth: number): boolean {
  return topColumnCount(listWidth) > 1;
}

/** Whether Unsaved draws as one-line table rows (word and IPA, meaning, songs, count) rather than stacked rows */
export function unsavedAsTable(listWidth: number): boolean {
  return listWidth >= UNSAVED_TABLE_MIN_WIDTH;
}

/** How Top's columns share the width (fractions that add up to 1), equal until a divider is dragged */
export const topColumnSharesDefault = (count: number): number[] => Array.from({ length: count }, () => 1 / count);
/** Saved widths for `count` columns; three and four columns keep their widths apart */
export const isTopColumnSharesOf = (count: number) => (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === count && v.every((x) => typeof x === 'number' && isFinite(x) && x > 0) &&
  Math.abs(v.reduce((a: number, b: number) => a + b, 0) - 1) < 0.01;
export const TOP_COLUMN_SHARES_DEFAULT: readonly number[] = topColumnSharesDefault(3);
export const isTopColumnShares = isTopColumnSharesOf(3);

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

/**
 * The level a Top row is colored and filtered by: the saved word's, or Known for a word on the known list
 * (e.g. from a vocabulary test), which Word Details shows at 100% (LYR-313). Undefined when it's neither
 */
export function topWordLevel(saved: { masteryLevel?: MasteryLevel } | undefined, listed: boolean): MasteryLevel | undefined {
  if (saved) return saved.masteryLevel ?? 'Seen';
  return listed ? 'Known' : undefined;
}
