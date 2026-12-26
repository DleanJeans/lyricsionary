import type { WordEntry } from '../types';
import { canReview, dueWords, orderDueWords, type ReviewSong } from './reviewQuiz';
import type { Skill } from './skills';

/**
 * A review setup for every due word (LYR-290): each language's due count, and its words in the order
 * the review asks them, worked out only when that language is picked. No quiz is built here: building
 * one compares the word with every saved word, so the picker builds only the ones it asks for. Songs'
 * Review once built 60 on the tap and the other 1,308 behind them, for a review of 20.
 */
export interface DueReviewSetup {
  dueItems: [];
  dueTotals: Record<string, number>;
  wordsForLanguage: (language: string) => WordEntry[];
}

interface DueState {
  words: WordEntry[];
  songs: ReviewSong[];
  excludedLanguages: string[];
}

/** The due words a setup is made from, by language, before their order is worked out */
function dueByLanguage(state: DueState, isExcluded: (language: string) => boolean, filter: ((w: WordEntry) => boolean) | undefined, now: number) {
  const byLanguage = new Map<string, WordEntry[]>();
  for (const w of dueWords(state.words, now, state.words)) {
    if ((filter && !filter(w)) || !canReview(w) || isExcluded(w.language)) continue;
    const list = byLanguage.get(w.language);
    if (list) list.push(w);
    else byLanguage.set(w.language, [w]);
  }
  return byLanguage;
}

// The last setup, kept for a minute while the words don't change: the no-song screen counts the due
// words as it opens, and its Review tap then starts from that count at once
let kept: { state: DueState; filter: unknown; at: number; setup: DueReviewSetup } | null = null;
const KEPT_MS = 60_000;

export function dueReviewSetup(
  state: DueState,
  isExcluded: (language: string) => boolean,
  filter?: (w: WordEntry) => boolean,
  now = Date.now()
): DueReviewSetup {
  if (
    kept &&
    kept.state.words === state.words &&
    kept.state.songs === state.songs &&
    kept.state.excludedLanguages === state.excludedLanguages &&
    kept.filter === filter &&
    now - kept.at >= 0 &&
    now - kept.at < KEPT_MS
  )
    return kept.setup;
  const byLanguage = dueByLanguage(state, isExcluded, filter, now);
  const dueTotals: Record<string, number> = {};
  for (const [language, list] of byLanguage) dueTotals[language] = list.length;
  // Each language is put in order once, when it's first asked for (orderDueWords compares a word
  // only with itself, so one language's order is the same as in the order of all of them)
  const ordered = new Map<string, WordEntry[]>();
  const wordsForLanguage = (language: string) => {
    let list = ordered.get(language);
    if (!list) ordered.set(language, (list = orderDueWords(byLanguage.get(language) ?? [], state.songs, state.words)));
    return list;
  };
  const setup: DueReviewSetup = { dueItems: [], dueTotals, wordsForLanguage };
  kept = { state: { words: state.words, songs: state.songs, excludedLanguages: state.excludedLanguages }, filter, at: now, setup };
  return setup;
}

/**
 * The words of a setup's list still due, as they are saved now. The list is made when the review opens,
 * so Back to setup would otherwise ask the words just answered again (LYR-66)
 */
export function stillDueIn(list: WordEntry[], words: WordEntry[], now: number, skills?: readonly Skill[]): WordEntry[] {
  const due = new Map(dueWords(words, now, words, skills).map((w) => [w.id, w]));
  return list.flatMap((w) => due.get(w.id) ?? []);
}

/** How many words are due in all, from the setup's counts */
export const dueTotal = (setup: DueReviewSetup) => Object.values(setup.dueTotals).reduce((a, b) => a + b, 0);

/** Tests only */
export function resetDueReviewSetup() {
  kept = null;
}

/**
 * Whether the review picker asks which languages and how many: always for a setup with no quiz built
 * yet (a dueReviewSetup), even with one language due, since only the count picked is built
 */
export function reviewAsksSetup(p: { languages: number; byLanguage: boolean; builtItems: number }): boolean {
  return p.languages > 1 || setupOnly(p);
}

/** A setup with no quiz built yet: the picker starts with its one language ticked */
export const setupOnly = (p: { byLanguage: boolean; builtItems: number }) => p.byLanguage && p.builtItems === 0;
