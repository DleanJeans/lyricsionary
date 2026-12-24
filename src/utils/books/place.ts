import type { BookPlace } from '../../types';

/** The line number the reader gives a sentence, unique in its chapter, for Learn's line code to tell lines apart */
export const bookLineIndex = (paragraph: number, sentence: number): number => paragraph * 1000 + sentence;

/** A sentence's place in a book, as a word's context keeps it */
export const sentencePlace = (chapter: number, paragraph: number, sentence: number): BookPlace => ({ chapter, paragraph, sentence });
