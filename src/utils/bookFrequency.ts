import type { BookChapter } from '../types';

/** A chapter as the word counts read a song: one sentence a line, in the book's languages */
export interface ChapterText {
  originalLyrics: string;
  originalLanguages: string[];
}

/** In Book mode Words › Top › Seen counts chapters as it counts songs, and sentences as it counts lines (LYR-313) */
export const chapterTexts = (languages: string[], chapters: BookChapter[]): ChapterText[] =>
  chapters.map((c) => ({ originalLyrics: c.paragraphs.flat().join('\n'), originalLanguages: languages }));

/** A Top row's "n songs · n lines", or "n chapters · n sentences" for words counted from books */
export function frequencyCounts(item: { songCount: number; sentenceCount: number }, fromBooks = false): string {
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  return `${plural(item.songCount, fromBooks ? 'chapter' : 'song')} · ${plural(item.sentenceCount, fromBooks ? 'sentence' : 'line')}`;
}
