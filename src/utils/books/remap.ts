import type { Book, BookChapter, BookPlace } from '../../types';

/** A paragraph as it's matched between two imports: footnote numbers left in the text by an older one, and their brackets (LYR-358), don't count */
export const paragraphKey = (sentences: string[]) => sentences.join(' ').replace(/[\d*†‡]+/g, '').replace(/\s*(\[\s*\]|\(\s*\))/g, '');

const DISTINCT_LENGTH = 60;

/**
 * A book's text rebuilt from the same file (LYR-227: chapters now follow the table of contents) keeps its
 * paragraphs but groups them into other chapters. This maps a place in the old chapters to the same paragraph in
 * the new ones, so the reading place and saved word contexts still point at their sentence. The old text, when
 * it's here, is matched paragraph by paragraph; without it (only the chapter sizes are known), by count.
 */
export function placeRemapper(
  oldChapters: ({ paragraphs: string[][] } | { paragraphs: number })[],
  newChapters: BookChapter[],
): (place: BookPlace) => BookPlace {
  const newPlaces: { chapter: number; paragraph: number; key: string }[] = [];
  newChapters.forEach((c, chapter) => c.paragraphs.forEach((p, paragraph) => newPlaces.push({ chapter, paragraph, key: paragraphKey(p) })));
  const oldStarts: number[] = [];
  const oldKeys: (string | null)[] = [];
  for (const c of oldChapters) {
    oldStarts.push(oldKeys.length);
    if (typeof c.paragraphs === 'number') for (let i = 0; i < c.paragraphs; i++) oldKeys.push(null);
    else for (const p of c.paragraphs) oldKeys.push(paragraphKey(p));
  }
  const last = Math.max(0, newPlaces.length - 1);
  // A long paragraph that's only once in the new text is the same one however far it moved (LYR-362)
  const only = new Map<string, number>();
  newPlaces.forEach(({ key }, k) => key.length >= DISTINCT_LENGTH && only.set(key, only.has(key) ? -1 : k));
  // Old paragraph index -> new paragraph index, walking both in order
  const map: number[] = [];
  let j = 0;
  oldKeys.forEach((key, i) => {
    if (key === null) {
      map.push(Math.min(i, last));
      return;
    }
    let found = -1;
    for (let k = j; k < Math.min(newPlaces.length, j + 50); k++) {
      if (newPlaces[k].key === key) {
        found = k;
        break;
      }
    }
    if (found < 0 && (only.get(key) ?? -1) >= j) found = only.get(key)!;
    if (found >= 0) j = found + 1;
    map.push(found >= 0 ? found : Math.min(j, last));
  });

  return (place) => {
    if (newPlaces.length === 0 || oldKeys.length === 0) return { ...place, chapter: 0, paragraph: 0 };
    const chapter = Math.min(Math.max(0, place.chapter), oldChapters.length - 1);
    const end = chapter + 1 < oldStarts.length ? oldStarts[chapter + 1] : oldKeys.length;
    const g = Math.min(oldStarts[chapter] + Math.max(0, place.paragraph), Math.max(oldStarts[chapter], end - 1));
    const to = newPlaces[map[Math.min(g, map.length - 1)]];
    return { ...place, chapter: to.chapter, paragraph: to.paragraph };
  };
}

/** A book's chapter list as its record keeps it: titles, sizes and the table of contents' nesting */
export const chapterList = (chapters: BookChapter[]): { title: string; paragraphs: number; level?: number }[] =>
  chapters.map((c) => (c.level ? { title: c.title, paragraphs: c.paragraphs.length, level: c.level } : { title: c.title, paragraphs: c.paragraphs.length }));

/** Whether `a`'s text was rebuilt (LYR-227) after `b`'s */
export const hasNewerText = (a: Pick<Book, 'textAt'>, b: Pick<Book, 'textAt'>) => (a.textAt ?? 0) > (b.textAt ?? 0);

/**
 * What a book's record says about its text, taken along whole when that text is the newer one (LYR-442). The place
 * goes with it, since it counts that text's chapters
 */
export const textFields = ({ textAt, chapters, wordCount, position, fileHash, parser }: Book): Pick<Book, 'textAt' | 'chapters' | 'wordCount' | 'position' | 'fileHash' | 'parser'> => ({
  textAt, chapters, wordCount, position, fileHash, ...(parser ? { parser } : {}),
});

/** How much of a book's old text (its paragraphs) is still in the new text, 0 to 1, to tell the same book from another */
export function sharedText(oldChapters: BookChapter[], newChapters: BookChapter[]): number {
  const keys = new Set(newChapters.flatMap((c) => c.paragraphs.map(paragraphKey)));
  const old = oldChapters.flatMap((c) => c.paragraphs.map(paragraphKey));
  return old.length ? old.filter((k) => keys.has(k)).length / old.length : 1;
}
