import type { WordEntry } from '../types';
import { canReview, dueWords, reviewItems, type ReviewItem, type ReviewSong } from './reviewQuiz';
import { dueTypes } from './wordQuiz';

/** The sidebar's Quick quiz (LYR-480) asks only Review's pick-from-options types about a word and its line */
export const QUICK_QUIZ_TYPES = ['meaning', 'lyric', 'lyric-blind'];

const pickable = (w: WordEntry, now: number) => dueTypes(w, now).some((t) => QUICK_QUIZ_TYPES.includes(t.id));

/** The due words the Quick quiz can ask, by language. `skip` has the words shown or asked elsewhere */
export function quickQuizWords(
  words: WordEntry[],
  now: number,
  isExcluded: (language: string) => boolean,
  skip: ReadonlySet<string> = new Set()
): Map<string, WordEntry[]> {
  const byLanguage = new Map<string, WordEntry[]>();
  for (const w of dueWords(words, now, words)) {
    if (skip.has(w.id) || isExcluded(w.language) || !canReview(w) || !pickable(w, now)) continue;
    const list = byLanguage.get(w.language);
    if (list) list.push(w);
    else byLanguage.set(w.language, [w]);
  }
  return byLanguage;
}

/** The next question for one language's words, in Review's order, or null when none can be built */
export function quickQuizItem(list: WordEntry[], words: WordEntry[], songs: ReviewSong[], now = Date.now(), random = Math.random): ReviewItem | null {
  for (const item of reviewItems(list, words, random, new Map(), songs, undefined, { lines: false, types: QUICK_QUIZ_TYPES })) {
    // A type still cooling down would add no points
    if (!item.typed && item.quiz.options.length > 1 && dueTypes(item.entry, now).some((t) => t.id === item.typeId)) return item;
  }
  return null;
}

/** The line with every whole-word copy of the word blanked out */
export function gapLine(line: string, wordAt: { start: number; end: number }): string {
  const word = line.slice(wordAt.start, wordAt.end);
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return line.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'), '_____');
}
