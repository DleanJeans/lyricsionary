import type { WordEntry } from '../types';
import { localDay } from './wordQuiz';

/** Words a warm-up asks, and how many must be due for one to be offered (LYR-370) */
export const WARM_UP_SIZE = 5;

/** The words saved from a book's chapter */
export const chapterWords = (words: WordEntry[], bookId: string, chapter: number) =>
  words.filter((w) => w.contexts?.some((c) => c.bookId === bookId && c.bookAt?.chapter === chapter));

/** The songs and chapters a warm-up was already offered for, for one day at a time */
export interface WarmUpsShown {
  day: string;
  ids: string[];
}

export function readWarmUps(json: string | null): WarmUpsShown | null {
  try {
    const saved = json ? JSON.parse(json) : null;
    return saved && typeof saved.day === 'string' && Array.isArray(saved.ids) ? saved : null;
  } catch {
    return null;
  }
}

/** The list with this one added, or null when it was already offered today */
export function offerWarmUp(shown: WarmUpsShown | null, id: string, now: number): WarmUpsShown | null {
  const day = localDay(now);
  if (shown?.day !== day) return { day, ids: [id] };
  return shown.ids.includes(id) ? null : { day, ids: [...shown.ids, id] };
}
