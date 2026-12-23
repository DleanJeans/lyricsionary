import { isLanguageExcluded } from '../store/useStore';
import type { WordEntry } from '../types';
import type { ReviewSong } from './reviewQuiz';
import { dueReviewSetup } from './dueReviewSetup';

/** A word saved from a book, whatever else it was saved from */
export const isBookWord = (word: WordEntry) => !!word.contexts?.some((c) => c.bookId);

/**
 * Books' review (LYR-267): the due words saved from books, or every due word with "Include words from
 * Songs" ticked, as a setup the review picker starts from. Only the counts are worked out here; a
 * language's words are put in order when it's picked (LYR-290)
 */
export function bookReviewSetup(
  state: { words: WordEntry[]; songs: ReviewSong[]; excludedLanguages: string[] },
  includeSongs: boolean,
  now = Date.now()
) {
  const wordFilter = includeSongs ? undefined : isBookWord;
  const setup = dueReviewSetup(state, (l) => isLanguageExcluded(state.excludedLanguages, l), wordFilter, now);
  return { books: true, ...setup, wordFilter };
}
