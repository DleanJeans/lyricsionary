import { isLanguageExcluded } from '../store/useStore';
import type { WordEntry } from '../types';
import type { ReviewSong } from './reviewQuiz';
import { dueReviewSetup } from './dueReviewSetup';

/** A word saved from a book, whatever else it was saved from */
export const isBookWord = (word: WordEntry) => !!word.contexts?.some((c) => c.bookId);

/** A word saved from a song, whatever else it was saved from */
export const isSongWord = (word: WordEntry) => !!word.contexts?.some((c) => !c.bookId && !!(c.songId || c.fromSong));

/**
 * Books' review (LYR-267): the due words saved from books, as a setup the review picker starts from.
 * Only the counts are worked out here; a language's words are put in order when it's picked (LYR-290)
 */
export function bookReviewSetup(
  state: { words: WordEntry[]; songs: ReviewSong[]; excludedLanguages: string[] },
  now = Date.now()
) {
  const setup = dueReviewSetup(state, (l) => isLanguageExcluded(state.excludedLanguages, l), isBookWord, now);
  return { source: 'books' as const, ...setup, wordFilter: isBookWord };
}
