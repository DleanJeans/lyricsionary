import type { AppMode, WordContext, WordEntry } from '../types';
import { isBookWord } from './bookReview';

/**
 * Whose words Words lists under its Songs | Books switch (wide web, LYR-325): Books' are the ones saved from
 * a book; Songs' the ones saved from a song, or from no book at all. A word saved from both shows in both
 */
export const isWordOfSource = (word: WordEntry, source: AppMode) =>
  source === 'books' ? isBookWord(word) : !isBookWord(word) || !!word.contexts?.some((c) => c.songId);

/** The saved line a Words row shows: the first from a song, or in Book mode the first from a book */
export const wordsLineContext = (contexts: WordContext[] | undefined, books: boolean) =>
  contexts?.find((c) => (books ? c.bookId : c.songId) && c.context?.trim()) ??
  contexts?.find((c) => (books ? c.songId : c.bookId) && c.context?.trim());
