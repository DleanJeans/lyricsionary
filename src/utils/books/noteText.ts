import type { BookNote } from '../../types';
import { splitSentences } from './sentences';

/**
 * A chapter's footnotes as book text (LYR-486), so their words are drawn, tapped and dragged like the page's: each
 * line of a note is a paragraph, numbered past any the chapter has, so its lines and word places never mix with them.
 */
export const NOTE_PARAGRAPH = 1_000_000;

export const isNoteParagraph = (paragraph: number): boolean => paragraph >= NOTE_PARAGRAPH;

export function noteTexts(notes: BookNote[], language?: string) {
  /** Each of those paragraphs' sentences */
  const sentences = new Map<number, string[]>();
  /** The note a paragraph is part of, whose mark is the place its words are saved at */
  const noteOf = new Map<number, BookNote>();
  /** A note's paragraphs, in order */
  const paragraphsOf = new Map<BookNote, number[]>();
  notes.forEach((note, i) => {
    const paragraphs: number[] = [];
    note.text.split('\n').forEach((line, k) => {
      const split = splitSentences(line, language);
      if (!split.length) return;
      const paragraph = NOTE_PARAGRAPH + i * 1000 + k;
      sentences.set(paragraph, split);
      noteOf.set(paragraph, note);
      paragraphs.push(paragraph);
    });
    paragraphsOf.set(note, paragraphs);
  });
  return { sentences, noteOf, paragraphsOf };
}
