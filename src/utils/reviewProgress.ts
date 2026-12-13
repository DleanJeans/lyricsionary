import AsyncStorage from '@react-native-async-storage/async-storage';
import { resumedReviewItem, type ReviewItem, type ReviewSong, type ReviewWay } from './reviewQuiz';
import { SKILLS, type Skill } from './skills';
import type { WordEntry } from '../types';

const KEY = '@lyricsionary_review_progress';
/** A review left this long ago starts over as a normal launch review */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** A right answer that was only partly right (accents off, or hinted), which the bar colors differently */
export type PartlyRight = 'close' | 'hinted';

/** How the words answered before a reload went, in order, for the bar's segments */
export interface ReviewPast {
  results: boolean[];
  /** Which right answers were only partly right, by position in results */
  partials: Record<number, PartlyRight>;
}

export const NO_PAST: ReviewPast = { results: [], partials: {} };

/** A running review as it's remembered, so a reload (web) or restart can carry on */
export interface SavedReview extends ReviewPast {
  /** The words still to ask, in order */
  ids: string[];
  /** The quiz type each of them was going to be asked as */
  types: (string | undefined)[];
  /** The skills the review was set to, when only some were ticked */
  skills?: Skill[];
}

/**
 * The running review as it should be remembered: the first tries still to ask, and how the `asked` ones
 * went, after the ones from before a reload (`past`)
 */
export function reviewSnapshot(
  firstTries: Pick<ReviewItem, 'entry' | 'typeId'>[],
  answers: boolean[],
  partials: Record<number, PartlyRight>,
  asked: number,
  past: ReviewPast = NO_PAST,
  skills?: readonly Skill[]
): SavedReview {
  const done = Math.min(asked, firstTries.length, answers.length);
  const results = [...past.results, ...answers.slice(0, done)];
  const all: Record<number, PartlyRight> = { ...past.partials };
  for (const [k, v] of Object.entries(partials)) if (Number(k) < done) all[Number(k) + past.results.length] = v;
  const left = firstTries.slice(done);
  return { ids: left.map((i) => i.entry.id), types: left.map((i) => i.typeId), results, partials: all, ...(skills ? { skills: [...skills] } : {}) };
}

/** The bar of a review carried on after a reload: the earlier answers, right or wrong, then this part's */
export function pastAndNow(past: ReviewPast, answers: boolean[], partials: Record<number, PartlyRight>): ReviewPast {
  const shifted = Object.fromEntries(Object.entries(partials).map(([k, v]) => [Number(k) + past.results.length, v]));
  return { results: [...past.results, ...answers], partials: { ...past.partials, ...shifted } };
}

export function saveReviewProgress(review: SavedReview) {
  AsyncStorage.setItem(KEY, JSON.stringify({ ...review, done: review.results.length, savedAt: Date.now() })).catch(() => {});
}

export function clearReviewProgress() {
  AsyncStorage.removeItem(KEY).catch(() => {});
}

const isPartlyRight = (v: unknown): v is PartlyRight => v === 'close' || v === 'hinted';

/** The remembered review, or null when there is none or it's too old */
export async function loadReviewState(now = Date.now()): Promise<SavedReview | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    const { ids, savedAt } = saved;
    if (!Array.isArray(ids) || !ids.length || typeof savedAt !== 'number' || now - savedAt > MAX_AGE_MS) return null;
    const types: unknown[] = Array.isArray(saved.types) ? saved.types : [];
    const kept = ids.flatMap((id: unknown, i: number) => (typeof id === 'string' ? [{ id, type: typeof types[i] === 'string' ? (types[i] as string) : undefined }] : []));
    // Saved before the answers were kept: only how many were answered, shown as right
    const results: boolean[] = Array.isArray(saved.results)
      ? saved.results.map((r: unknown) => r === true)
      : Array<boolean>(typeof saved.done === 'number' && saved.done > 0 ? Math.floor(saved.done) : 0).fill(true);
    const partials: Record<number, PartlyRight> = {};
    if (saved.partials && typeof saved.partials === 'object') {
      for (const [k, v] of Object.entries(saved.partials)) if (isPartlyRight(v) && Number(k) >= 0 && Number(k) < results.length) partials[Number(k)] = v;
    }
    const skills: Skill[] = Array.isArray(saved.skills) ? saved.skills.filter((s: unknown): s is Skill => SKILLS.includes(s as Skill)) : [];
    return { ids: kept.map((k) => k.id), types: kept.map((k) => k.type), results, partials, ...(skills.length ? { skills } : {}) };
  } catch {
    return null;
  }
}

/** The remembered words still to ask, or null when there are none or they are too old */
export async function loadReviewProgress(now = Date.now()): Promise<string[] | null> {
  return (await loadReviewState(now))?.ids ?? null;
}

/**
 * The quizzes of the remembered words (those still saved), in their order, to carry on the review: one
 * for each word, as the quiz type it was going to be asked as, so the review keeps its count
 */
export function restoreReviewItems(
  ids: string[],
  words: WordEntry[],
  songs: ReviewSong[],
  { types = [], skills }: { types?: (string | undefined)[]; skills?: readonly Skill[] } = {},
  build: typeof resumedReviewItem = resumedReviewItem
): ReviewItem[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  const counts = new Map<ReviewWay, number>();
  const items: ReviewItem[] = [];
  ids.forEach((id, i) => {
    const entry = byId.get(id);
    const item = entry ? build(entry, types[i], words, songs, counts, skills) : null;
    if (item) items.push(item);
  });
  return items;
}
