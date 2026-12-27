import { findSearchMatches } from './search';

/** Lines a book's sentence takes on Words at most (LYR-532) */
export const BOOK_LINE_LIMIT = 3;

/** How many characters fit in BOOK_LINE_LIMIT lines of a width, with room left for words that wrap early */
export function charsForWidth(width: number, fontSize = 13): number {
  return Math.floor(width / (fontSize * 0.52)) * BOOK_LINE_LIMIT - 14;
}

/**
 * A long sentence cut down to about `maxChars`, with the word in the middle and "…" where text was left out.
 * Cuts fall between words
 */
export function clipAroundWord(text: string, word: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const [from, to] = findSearchMatches(text, word)[0] ?? [0, 0];
  const spare = Math.max(0, maxChars - (to - from));
  // Half on each side; what one side can't use goes to the other
  let start = Math.max(0, from - Math.floor(spare / 2));
  const end = Math.min(text.length, Math.max(to, start + maxChars));
  start = Math.max(0, Math.min(start, end - maxChars));
  // Move the cuts to word boundaries, never into the word itself
  if (start > 0 && text[start - 1] !== ' ') {
    const space = text.indexOf(' ', start);
    if (space >= 0 && space < from) start = space + 1;
  }
  let stop = end;
  if (end < text.length && text[end] !== ' ') {
    const space = text.lastIndexOf(' ', end);
    if (space >= to) stop = space;
  }
  return `${start > 0 ? '…\u00a0' : ''}${text.slice(start, stop).trim()}${stop < text.length ? '\u00a0…' : ''}`;
}
