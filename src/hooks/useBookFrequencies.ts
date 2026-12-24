import { useEffect, useReducer } from 'react';
import { loadBookText } from '../services/bookText';
import { useBooks } from '../store/useBooks';
import { makeIgnoredWordChecker, useStore } from '../store/useStore';
import type { Book } from '../types';
import { chapterTexts, type ChapterText } from '../utils/bookFrequency';
import { countWordOccurrences, precountSongWords, type WordFrequency } from '../utils/wordFrequency';

type Ignored = ReturnType<typeof useStore.getState>['ignoredWords'];

/** Changes only when a book's words can: not as its reading place moves */
const booksKey = (books: Book[]) =>
  books.filter((b) => !b.notHere).map((b) => `${b.id}:${b.textAt ?? 0}:${b.languages.join(',')}`).join('|');

// Each book's chapters, read once, so its words are counted once (countWordOccurrences keeps them by chapter)
const texts = new Map<string, Promise<ChapterText[]>>();
let ranked: { key: string; ignored: Ignored; list: WordFrequency[] } | null = null;
let ranking: { key: string; ignored: Ignored; done: Promise<void> } | null = null;

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function rankBooks(key: string, ignored: Ignored): Promise<void> {
  const books = useBooks.getState().books.filter((b) => !b.notHere);
  const keys = books.map((b) => booksKey([b]));
  for (const old of [...texts.keys()]) if (!keys.includes(old)) texts.delete(old);
  const chapters: ChapterText[] = [];
  for (const [i, book] of books.entries()) {
    let text = texts.get(keys[i]);
    if (!text) {
      text = loadBookText(book.id).then((t) => chapterTexts(book.languages, t?.chapters ?? []));
      texts.set(keys[i], text);
    }
    try {
      chapters.push(...(await text));
    } catch (e) {
      texts.delete(keys[i]);
      console.warn('Reading a book to count its words failed', e);
    }
  }
  // A chapter at a time, so the screen keeps answering taps
  for (const chapter of chapters) {
    precountSongWords([chapter]);
    await nextFrame();
  }
  ranked = { key, ignored, list: countWordOccurrences(chapters, makeIgnoredWordChecker(ignored)) };
}

/**
 * The words of the books on this device ranked like the songs' (LYR-313): songCount is the chapters a word
 * is in, sentenceCount its sentences. Null while not asked for, or until they're first counted
 */
export function useBookFrequencies(enabled: boolean): WordFrequency[] | null {
  const key = useBooks((s) => (enabled ? booksKey(s.books) : ''));
  const ignored = useStore((s) => s.ignoredWords);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const current = !!ranked && ranked.key === key && ranked.ignored === ignored;
  useEffect(() => {
    if (!enabled || current) return;
    let shown = true;
    if (!ranking || ranking.key !== key || ranking.ignored !== ignored) {
      ranking = { key, ignored, done: rankBooks(key, ignored).catch((e) => console.warn('Counting book words failed', e)) };
    }
    void ranking.done.then(() => shown && refresh());
    return () => {
      shown = false;
    };
  }, [enabled, current, key, ignored]);
  // The last count of these books stays up while a newly ignored word is being left out
  return enabled && ranked?.key === key ? ranked.list : null;
}
