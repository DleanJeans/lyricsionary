import type { BookChapter } from '../../types';

/** A sentence that has the searched text (LYR-214) */
export interface BookMatch {
  chapter: number;
  paragraph: number;
  sentence: number;
  text: string;
}

/** Search text as compared: lower case, extra spaces dropped */
export const searchKey = (query: string): string => query.trim().replace(/\s+/g, ' ').toLowerCase();

/** The sentences of a chapter that have the text, in reading order */
export function findInChapter(paragraphs: string[][], query: string, chapter = 0): BookMatch[] {
  const q = searchKey(query);
  if (!q) return [];
  const matches: BookMatch[] = [];
  paragraphs.forEach((sentences, paragraph) =>
    sentences.forEach((text, sentence) => {
      if (text.replace(/\s+/g, ' ').toLowerCase().includes(q)) matches.push({ chapter, paragraph, sentence, text });
    })
  );
  return matches;
}

/** The sentences of the whole book that have the text, up to `limit`, and how many there are in all */
export function findInBook(chapters: BookChapter[], query: string, limit = 200): { matches: BookMatch[]; total: number; chapters: number } {
  let total = 0;
  let inChapters = 0;
  const matches: BookMatch[] = [];
  chapters.forEach((c, i) => {
    const found = findInChapter(c.paragraphs, query, i);
    if (found.length) inChapters++;
    total += found.length;
    for (const m of found) if (matches.length < limit) matches.push(m);
  });
  return { matches, total, chapters: inChapters };
}

/** A match's whole sentence split around the text (never cut short: UI text isn't truncated), to mark it */
export function matchParts(text: string, query: string): { before: string; match: string; after: string } {
  const flat = text.replace(/\s+/g, ' ');
  const q = searchKey(query);
  const at = q ? flat.toLowerCase().indexOf(q) : -1;
  if (at < 0) return { before: flat, match: '', after: '' };
  return { before: flat.slice(0, at), match: flat.slice(at, at + q.length), after: flat.slice(at + q.length) };
}
