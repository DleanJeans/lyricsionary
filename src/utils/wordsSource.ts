import type { AppMode, WordEntry } from '../types';
import { isBookWord } from './bookReview';

/**
 * Whose words Words lists under its Songs | Books switch (wide web, LYR-325): Books' are the ones saved from
 * a book; Songs' the ones saved from a song, or from no book at all. A word saved from both shows in both
 */
export const isWordOfSource = (word: WordEntry, source: AppMode) =>
  source === 'books' ? isBookWord(word) : !isBookWord(word) || !!word.contexts?.some((c) => c.songId);
