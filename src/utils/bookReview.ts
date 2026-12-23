import { isLanguageExcluded } from '../store/useStore';
import type { WordEntry } from '../types';
import { canReview, dueWords, orderDueWords, type ReviewSong } from './reviewQuiz';

/** A word saved from a book, whatever else it was saved from */
export const isBookWord = (word: WordEntry) => !!word.contexts?.some((c) => c.bookId);

/**
 * Books' review (LYR-267): the due words saved from books, or every due word with "Include words from
 * Songs" ticked, as a setup the review picker starts from
 */
export function bookReviewSetup(
  state: { words: WordEntry[]; songs: ReviewSong[]; excludedLanguages: string[] },
  includeSongs: boolean,
  now = Date.now()
) {
  const wordFilter = includeSongs ? undefined : isBookWord;
  const due = dueWords(state.words, now, state.words).filter(
    (w) => (!wordFilter || wordFilter(w)) && canReview(w) && !isLanguageExcluded(state.excludedLanguages, w.language)
  );
  const ordered = orderDueWords(due, state.songs, state.words);
  const dueTotals: Record<string, number> = {};
  for (const w of ordered) dueTotals[w.language] = (dueTotals[w.language] ?? 0) + 1;
  return {
    books: true,
    dueItems: [],
    dueTotals,
    wordsForLanguage: (language: string) => ordered.filter((w) => w.language === language),
    wordFilter,
  };
}
