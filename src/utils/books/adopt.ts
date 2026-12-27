import type { Book, BookChapter, BookPlace, WordContext, WordEntry } from '../../types';
import { isSnippetBookId } from '../snippets/ids';
import { paragraphKey } from './remap';

/*
 * Words saved from a book whose record is gone (LYR-405): deleted and imported again, or imported on another device,
 * the same book gets a new id, so their contexts count as a second book. These move them to the book listed here.
 */

/** A title as two imports of a book are matched: case, punctuation and spacing don't count */
export const titleKey = (title = '') => title.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const textKey = (sentences: string[]) => paragraphKey(sentences).normalize('NFC').replace(/\s+/g, ' ').trim();

export interface OrphanedBook {
  titles: Set<string>;
  contexts: WordContext[];
  wordIds: Set<string>;
}

/** Whether a book has this title key, as it's named now or was when imported */
export const hasTitle = (book: Pick<Book, 'title' | 'fileTitle'>, has: (key: string) => boolean) =>
  [book.title, book.fileTitle].some((title) => !!titleKey(title) && has(titleKey(title)));

/** The contexts that point at a book that isn't listed, by that book's id */
export function orphanedBooks(words: WordEntry[], books: Pick<Book, 'id'>[]): Map<string, OrphanedBook> {
  const listed = new Set(books.map((b) => b.id));
  const orphans = new Map<string, OrphanedBook>();
  for (const word of words) {
    for (const context of word.contexts ?? []) {
      const { bookId, bookTitle } = context;
      // A snippet (LYR-488) isn't a listed book, and its words never move to one
      if (!bookId || listed.has(bookId) || isSnippetBookId(bookId)) continue;
      const orphan = orphans.get(bookId) ?? { titles: new Set<string>(), contexts: [], wordIds: new Set<string>() };
      if (titleKey(bookTitle)) orphan.titles.add(titleKey(bookTitle));
      orphan.contexts.push(context);
      orphan.wordIds.add(word.id);
      orphans.set(bookId, orphan);
    }
  }
  return orphans;
}

/** Finds a context's sentence in a book's text, the one nearest its old place when it's there twice */
export function sentenceFinder(chapters: BookChapter[]): (context: WordContext) => BookPlace | null {
  const paragraphs = chapters.flatMap((c, chapter) => c.paragraphs.map((sentences, paragraph) => ({ chapter, paragraph, sentences, key: textKey(sentences) })));
  return (context) => {
    const key = textKey([context.context]);
    if (!key) return null;
    const old = context.bookAt;
    const far = (p: { chapter: number; paragraph: number }) => (old ? Math.abs(p.chapter - old.chapter) * 100_000 + Math.abs(p.paragraph - old.paragraph) : 0);
    let best: (typeof paragraphs)[number] | null = null;
    for (const p of paragraphs) if (p.key.includes(key) && (!best || far(p) < far(best))) best = p;
    // A word saved from a footnote goes back to the footnote's mark (LYR-486)
    if (!best) {
      for (let chapter = 0; chapter < chapters.length; chapter++) {
        const note = chapters[chapter].notes?.find((n) => textKey([n.text]).includes(key));
        if (note) return { chapter, paragraph: note.paragraph, sentence: note.sentence };
      }
      return null;
    }
    const keys = best.sentences.map((s) => textKey([s]));
    let sentence = keys.findIndex((s) => s.includes(key));
    if (sentence < 0) sentence = keys.findIndex((s) => s && key.startsWith(s));
    return { chapter: best.chapter, paragraph: best.paragraph, ...(sentence >= 0 ? { sentence } : {}) };
  };
}

const sameSense = (a: WordContext, b: WordContext) =>
  a.bookId === b.bookId &&
  textKey([a.context]) === textKey([b.context]) &&
  (a.occurrence || 1) === (b.occurrence || 1) &&
  (a.definition ?? '') === (b.definition ?? '') &&
  (a.partOfSpeech ?? '') === (b.partOfSpeech ?? '');

/**
 * The words with their contexts from the missing book `from` moved to `to`. A sentence saved from both is kept once.
 * With `neverBack`, a context that was once moved away from `to` stays, so two devices that each hold their own copy
 * don't pass it to and fro. Only contexts change; words that have none of these are the same objects.
 */
export function moveToBook(
  words: WordEntry[],
  from: string,
  to: Pick<Book, 'id' | 'title'>,
  find: (context: WordContext) => BookPlace | null,
  neverBack = false,
): WordEntry[] {
  return words.map((word) => {
    const moves = (c: WordContext) => c.bookId === from && !(neverBack && c.movedFrom?.includes(to.id));
    if (!word.contexts?.some(moves)) return word;
    const contexts: WordContext[] = word.contexts.filter((c) => !moves(c));
    for (const context of word.contexts.filter(moves)) {
      // An old place that isn't found again would open some other sentence, so it's left out
      const { bookAt: _old, ...rest } = context;
      const bookAt = find(context);
      const moved: WordContext = { ...rest, bookId: to.id, bookTitle: to.title, movedFrom: [...(context.movedFrom ?? []), from], ...(bookAt ? { bookAt } : {}) };
      const twin = contexts.findIndex((c) => sameSense(c, moved));
      if (twin < 0) contexts.push(moved);
      else contexts[twin] = { ...moved, ...contexts[twin] };
    }
    return { ...word, contexts };
  });
}
