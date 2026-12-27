import type { BookChapter, Snippet, TextSource } from '../types';

/** A chapter as the word counts read a song: one sentence a line, in the book's languages */
export interface ChapterText {
  originalLyrics: string;
  originalLanguages: string[];
}

/** In Book mode Words › Top › Seen counts chapters as it counts songs, and sentences as it counts lines (LYR-313) */
export const chapterTexts = (languages: string[], chapters: BookChapter[]): ChapterText[] =>
  chapters.map((c) => ({ originalLyrics: c.paragraphs.flat().join('\n'), originalLanguages: languages }));

const UNITS: Record<TextSource, [string, string]> = {
  all: ['text', 'line'],
  songs: ['song', 'line'],
  books: ['chapter', 'sentence'],
  snippets: ['text', 'line'],
};

/** A Top row's "n songs · n lines", "n chapters · n sentences" for books, or "n texts · n lines" */
export function frequencyCounts(item: { songCount: number; sentenceCount: number }, source: TextSource = 'songs'): string {
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const [text, line] = UNITS[source];
  return `${plural(item.songCount, text)} · ${plural(item.sentenceCount, line)}`;
}

/** A snippet as the word counts read a song: a line of it is a line */
const snippetChapters = new WeakMap<Snippet, ChapterText>();
export const snippetTexts = (snippets: Snippet[]): ChapterText[] =>
  snippets.map((s) => {
    let text = snippetChapters.get(s);
    if (!text) snippetChapters.set(s, (text = { originalLyrics: s.text, originalLanguages: [s.language] }));
    return text;
  });
