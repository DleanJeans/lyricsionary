import { draggedPhrase } from '../cjkWords';
import { isTappableLyric } from '../cleanLyrics';

/**
 * The phrase a drag across a book sentence selects (LYR-222), as in Learn's song lines: from token `from` to
 * token `to` of the sentence's tokens (`tokenEnds` = where each token ends in the sentence). Returns the
 * words and which time the phrase comes up in the sentence, or null when it isn't a word to look up.
 */
export function bookDraggedPhrase(
  text: string,
  textWords: string[],
  tokenEnds: number[],
  from: number,
  to: number,
): { word: string; from: number; to: number; occurrence: number } | null {
  const range = draggedPhrase(textWords, from, to);
  if (!range.word || !isTappableLyric(range.word)) return null;
  const end = tokenEnds[range.to];
  const occurrence = Math.max(1, text.slice(0, end).split(range.word).length - 1);
  return { ...range, occurrence };
}
