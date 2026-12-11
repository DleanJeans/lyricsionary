import AsyncStorage from '@react-native-async-storage/async-storage';
import { reviewItems, type ReviewItem } from './reviewQuiz';
import type { WordEntry } from '../types';

const KEY = '@lyricsionary_review_progress';
/** A review left this long ago starts over as a normal launch review */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** The words of the running review that are still to ask, in order, kept so a reload (web) or restart can carry on */
export function saveReviewProgress(ids: string[], done = 0) {
  AsyncStorage.setItem(KEY, JSON.stringify({ ids, done, savedAt: Date.now() })).catch(() => {});
}

export function clearReviewProgress() {
  AsyncStorage.removeItem(KEY).catch(() => {});
}

/** The remembered words still to ask and how many of the review were already answered, or null when there are none or they are too old */
export async function loadReviewState(now = Date.now()): Promise<{ ids: string[]; done: number } | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const { ids, savedAt, done } = JSON.parse(raw);
    if (!Array.isArray(ids) || !ids.length || typeof savedAt !== 'number' || now - savedAt > MAX_AGE_MS) return null;
    return { ids: ids.filter((id): id is string => typeof id === 'string'), done: typeof done === 'number' && done > 0 ? Math.floor(done) : 0 };
  } catch {
    return null;
  }
}

/** The remembered words still to ask, or null when there are none or they are too old */
export async function loadReviewProgress(now = Date.now()): Promise<string[] | null> {
  return (await loadReviewState(now))?.ids ?? null;
}

/** The quizzes of the remembered words (those still saved), in their order, to carry on the review */
export function restoreReviewItems(ids: string[], words: WordEntry[], songs: Parameters<typeof reviewItems>[4]): ReviewItem[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  const entries = ids.map((id) => byId.get(id)).filter((w): w is WordEntry => !!w);
  return Array.from(reviewItems(entries, words, Math.random, new Map(), songs, undefined, { keepOrder: true }));
}
