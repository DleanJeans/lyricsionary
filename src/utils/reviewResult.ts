import type { ReviewItem } from './reviewQuiz';

/** Where a Review done card opens: the song and the lyric line (with which occurrence of the word) it was asked from */
export interface ReviewResultTarget {
  songId: string;
  word: string;
  line: string;
  occurrence?: number;
}

/** The song line a Review done card opens, or null when the card has no song or line to open */
export function reviewResultTarget(item: Pick<ReviewItem, 'entry' | 'line' | 'unsaved' | 'lineTyping'>): ReviewResultTarget | null {
  const line = item.line?.trim();
  if (!line) return null;
  const context = item.unsaved ? undefined : item.entry.contexts?.find((c) => c.context?.trim() === line);
  const songId = item.unsaved?.songId ?? item.lineTyping?.songId ?? context?.songId;
  if (!songId) return null;
  return { songId, word: item.entry.word, line, occurrence: context?.occurrence };
}
