import AsyncStorage from '@react-native-async-storage/async-storage';
import { daysBetween } from './days';
import { createListeners } from './listeners';
import type { WordEntry } from '../types';
import type { LanguageLevelRows } from './reviewLevels';
import type { SourceGain } from './reviewGains';
import type { GoalMet } from './reviewGoal';

/** One word answered in a review: its first try (practice retries at the end aren't saved) */
export interface ReviewLogItem {
  wordId: string;
  word: string;
  language: string;
  meaning?: string;
  /** The quiz type's id (QUIZ_TYPES), when known */
  type?: string;
  correct: boolean;
  hinted?: boolean;
  /** The skill points the answer moved the word by; unknown for reviews rebuilt from answers */
  points?: number;
  at: number;
  /** The lyric line it was asked from, where the word sits in it, and the line's translation (LYR-122; saved when the review ends) */
  line?: string;
  wordAt?: { start: number; end: number };
  translation?: string;
  /** The song the line is from, and which time the word comes up in it, so the card opens the song there */
  songId?: string;
  occurrence?: number;
}

/** A past review: the words asked in one round of a review, in order */
export interface ReviewLog {
  id: string;
  startedAt: number;
  endedAt: number;
  items: ReviewLogItem[];
  /** How long it was left half way, in ms, which its length leaves out (LYR-682) */
  away?: number;
  /** Pieced together from the words' answer history, from before reviews were saved */
  rebuilt?: boolean;
  /** What Review done showed when the round ended (LYR-122), so a past review opens as the same page */
  result?: ReviewLogResult;
}

/** Review done's summary of a round, kept with its log */
export interface ReviewLogResult {
  /** Missed words asked once more at the end, and how many of those were right */
  retries?: { right: number; total: number };
  leveledUp?: number;
  dropped?: number;
  /** The Level progress rows (compactLevelGains) */
  levels?: LanguageLevelRows[];
  /** The streak goals the round met, and the songs and books it moved up (LYR-370) */
  goals?: GoalMet[];
  gains?: SourceGain[];
}

/** A running review's log, as the review left half way keeps it so it goes on in the same one, here or on another device */
export type RunningReviewLog = Omit<ReviewLog, 'result' | 'rebuilt'>;

/** What a word's card shows besides its answer: the line it was asked from */
export type ReviewLogLine = Pick<ReviewLogItem, 'line' | 'wordAt' | 'translation' | 'songId' | 'occurrence'>;

const KEY = '@lyricsionary_review_log';
/** Reviews kept, newest first; older ones are dropped */
export const MAX_REVIEW_LOGS = 300;
/** Answers further apart than this start another rebuilt review */
export const REBUILD_GAP_MS = 10 * 60 * 1000;

let logs: ReviewLog[] | null = null;
let loading: Promise<ReviewLog[]> | null = null;
/** True from a review's start to its end: only then are answers saved to the log */
let open = false;
let current: ReviewLog | null = null;
/** When the running review was carried on, until its first answer since */
let resumedAt: number | null = null;
/** The log of the round that ended last, which Review done adds its result to */
let lastEnded: ReviewLog | null = null;
const { subscribe, notify } = createListeners();

export const subscribeReviewLogs = subscribe;

export async function loadReviewLogs(): Promise<ReviewLog[]> {
  if (logs) return logs;
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.filter((l) => l && Array.isArray(l.items)) : [];
      })
      .catch(() => [])
      .then((loaded: ReviewLog[]) => {
        // Answers saved while it loaded stay on top
        logs = [...(logs ?? []), ...loaded.filter((l) => !logs?.some((m) => m.id === l.id))];
        loading = null;
        return logs;
      });
  }
  return loading;
}

function save() {
  if (!logs) return;
  logs = logs.slice(0, MAX_REVIEW_LOGS);
  AsyncStorage.setItem(KEY, JSON.stringify(logs)).catch(() => {});
  notify();
}

/**
 * A review round starts: its answers go into a new log, made on its first answer. One carried on after it was
 * left half way goes on in the log it had (`from`), so Review history has it once and whole (LYR-682)
 */
export function beginReviewLog(from?: RunningReviewLog) {
  open = true;
  current = null;
  lastEnded = null;
  resumedAt = null;
  if (!from?.items.length) return;
  const review: ReviewLog = { ...from, items: from.items.map((i) => ({ ...i })) };
  current = review;
  resumedAt = Date.now();
  void loadReviewLogs().then(() => {
    logs = [review, ...(logs ?? []).filter((l) => l.id !== review.id)];
    save();
  });
}

/** The running review's log so far, to keep with the review left half way; undefined before its first answer */
export function runningReviewLog(): RunningReviewLog | undefined {
  if (!open || !current) return undefined;
  const { result: _result, rebuilt: _rebuilt, ...rest } = current;
  return rest;
}

/** The round is over (done, closed, or another round starts) */
export function endReviewLog() {
  open = false;
  if (current) lastEnded = current;
  current = null;
}

/**
 * Keeps Review done's result with the round that just ended (LYR-122): the summary, and each word's
 * line by its id. Returns the log's id, or undefined when the round saved no answers.
 */
export function saveReviewResult(result: ReviewLogResult, lines: Map<string, ReviewLogLine>): string | undefined {
  const review = lastEnded ?? current;
  if (!review) return undefined;
  review.result = result;
  review.items = review.items.map((i) => {
    const l = lines.get(i.wordId);
    if (!l) return i;
    const extra = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== undefined && v !== ''));
    return { ...i, ...extra };
  });
  if (logs && !logs.includes(review)) logs = logs.map((l) => (l.id === review.id ? review : l));
  save();
  return review.id;
}

export const isReviewLogOpen = () => open;

/** Saves an answer to the running review's log; does nothing outside a review (e.g. a notification quiz) */
export async function logReviewAnswer(item: ReviewLogItem) {
  if (!open) return;
  if (!current) {
    current = { id: `${item.at}-${item.wordId}`, startedAt: item.at, endedAt: item.at, items: [] };
    const review = current;
    await loadReviewLogs();
    logs = [review, ...(logs ?? []).filter((l) => l.id !== review.id)];
  }
  const review = current;
  if (!review) return;
  // Carried on: the time it was left for isn't part of it. An answer given before that is only saved now
  if (resumedAt !== null && item.at >= resumedAt) {
    review.away = (review.away ?? 0) + Math.max(0, resumedAt - review.endedAt);
    resumedAt = null;
  }
  // A word answered twice in one round (e.g. a line and then the word) keeps its first answer
  if (!review.items.some((i) => i.wordId === item.wordId)) review.items.push(item);
  review.endedAt = Math.max(review.endedAt, item.at);
  save();
}

/** Takes an undone answer back out of the running review's log */
export function unlogReviewAnswer(wordId: string) {
  if (!current) return;
  const review = current;
  review.items = review.items.filter((i) => i.wordId !== wordId);
  if (!review.items.length) {
    logs = (logs ?? []).filter((l) => l.id !== review.id);
    current = null;
  }
  save();
}

/** The meaning a review row shows: the most used saved meaning, else the first definition */
export function wordMeaning(w: Pick<WordEntry, 'contexts' | 'definitions'>): string | undefined {
  const counts = new Map<string, number>();
  for (const c of w.contexts ?? []) {
    const d = c.definition?.trim();
    if (d) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return top ?? (w.definitions?.[0]?.text?.trim() || undefined);
}

/** Clears the log and the running review, for tests */
export function resetReviewLogs(list: ReviewLog[] = []) {
  logs = list;
  loading = null;
  open = false;
  current = null;
  lastEnded = null;
  resumedAt = null;
}

/**
 * Reviews from before the log was kept, pieced together from each word's answers: answers less than
 * REBUILD_GAP_MS apart make one review. Answers after `before` (when the log starts) are left out.
 */
export function rebuildReviews(words: WordEntry[], before: number = Infinity): ReviewLog[] {
  const answers: ReviewLogItem[] = [];
  for (const w of words) {
    for (const e of w.history ?? []) {
      if (!e.kind || e.retry || e.at >= before) continue;
      answers.push({ wordId: w.id, word: w.word, language: w.language, meaning: wordMeaning(w), type: e.type, correct: !!e.correct, hinted: e.hinted, at: e.at });
    }
  }
  answers.sort((a, b) => a.at - b.at);
  const out: ReviewLog[] = [];
  let group: ReviewLogItem[] = [];
  let lastAt = 0;
  const flush = () => {
    if (!group.length) return;
    out.push({ id: `rebuilt-${group[0].at}`, startedAt: group[0].at, endedAt: lastAt, items: group, rebuilt: true });
    group = [];
  };
  for (const a of answers) {
    if (group.length && a.at - lastAt > REBUILD_GAP_MS) flush();
    // A word asked again in the same review (e.g. re-asked after a miss) counts once, by its first answer, like saved reviews
    if (!group.some((g) => g.wordId === a.wordId)) group.push(a);
    lastAt = a.at;
  }
  flush();
  return out.reverse();
}

/** Every past review, newest first: the saved ones, then those rebuilt from answers before the first saved one */
export function allReviews(saved: ReviewLog[], words: WordEntry[]): ReviewLog[] {
  const real = saved.filter((l) => l.items.length);
  const firstSaved = real.reduce((min, l) => Math.min(min, l.startedAt), Infinity);
  return [...real, ...rebuildReviews(words, firstSaved)].sort((a, b) => b.startedAt - a.startedAt);
}

/** The day heading a review sits under: Today, Yesterday, else e.g. "Mon, Dec 7" (with the year when not this year) */
export function reviewDayLabel(at: number, now = Date.now()): string {
  const days = daysBetween(at, now);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const d = new Date(at);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function reviewTimeLabel(at: number): string {
  return new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** How long the review took, e.g. "12 min"; "under 1 min" for a quick one */
export function reviewDurationLabel(review: Pick<ReviewLog, 'startedAt' | 'endedAt' | 'rebuilt' | 'away'>): string {
  const min = Math.round((review.endedAt - review.startedAt - (review.away ?? 0)) / 60000);
  if (min < 1) return 'under 1 min';
  return `${review.rebuilt ? 'about ' : ''}${min} min`;
}

/** Reviews grouped under their day headings, newest first */
export function groupReviewsByDay(reviews: ReviewLog[], now = Date.now()): { day: string; reviews: ReviewLog[] }[] {
  const out: { day: string; reviews: ReviewLog[] }[] = [];
  for (const r of reviews) {
    const day = reviewDayLabel(r.startedAt, now);
    const last = out[out.length - 1];
    if (last?.day === day) last.reviews.push(r);
    else out.push({ day, reviews: [r] });
  }
  return out;
}

export function reviewScore(review: ReviewLog) {
  const right = review.items.filter((i) => i.correct).length;
  return { right, wrong: review.items.length - right, total: review.items.length };
}

/** The score's color band: most right, about two thirds, or fewer */
export function scoreTone(right: number, total: number): 'good' | 'ok' | 'bad' {
  if (!total) return 'ok';
  const ratio = right / total;
  return ratio >= 0.8 ? 'good' : ratio >= 0.6 ? 'ok' : 'bad';
}

/** How many times a word was quizzed in the 7 days before `now`, from its answers */
export function timesAskedThisWeek(word: Pick<WordEntry, 'history'> | undefined, now = Date.now()): number {
  const since = now - 7 * 86400000;
  return (word?.history ?? []).filter((e) => e.kind && !e.retry && e.at > since && e.at <= now).length;
}

/** A word asked this often in a week gets the "asked n times this week" tag */
export const REPEAT_TAG_MIN = 3;

/**
 * How many word chips fit one row of `available` px, in order, given the measured widths of the first
 * ones; when not all of the `total` fit, "+n more" takes room too (`moreWidth`: a width, or a function of
 * how many would be left out, as the label grows with its digits). Always at least one.
 */
export function chipsThatFit(
  widths: number[],
  total: number,
  available: number,
  gap: number,
  moreWidth: number | ((left: number) => number),
): number {
  let used = 0;
  let fit = 0;
  for (let k = 1; k <= widths.length; k++) {
    used += widths[k - 1] + (k > 1 ? gap : 0);
    const more = typeof moreWidth === 'function' ? moreWidth(total - k) : moreWidth;
    const room = k < total ? available - gap - more : available;
    // No break: the last chip needs no room for "+n more", so it can fit where the one before didn't
    if (used <= room) fit = k;
  }
  return Math.max(1, Math.min(fit, total));
}

/** The languages of a review with how many words each, most first */
export function reviewLanguages(review: ReviewLog): [string, number][] {
  const counts = new Map<string, number>();
  for (const i of review.items) counts.set(i.language, (counts.get(i.language) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * Which word chips to show in one row of `available` px: as many as fit, preferring earlier ones but
 * letting a later, narrower chip take room a wide one would waste. Returns their indices, in order.
 * Room for "+n more" (`moreWidth`, see chipsThatFit) is kept when some are left out.
 */
export function chipsPicked(
  widths: number[],
  total: number,
  available: number,
  gap: number,
  moreWidth: number | ((left: number) => number),
): number[] {
  const n = widths.length;
  const sorted = [...widths].sort((a, b) => a - b);
  const sumSmallest = (k: number, from: number[]) => from.slice(0, k).reduce((a, w, i) => a + w + (i ? gap : 0), 0);
  let k = 1;
  for (let c = n; c >= 1; c--) {
    const more = typeof moreWidth === 'function' ? moreWidth(total - c) : moreWidth;
    const room = c < total ? available - gap - more : available;
    if (sumSmallest(c, sorted) <= room) {
      k = c;
      break;
    }
  }
  const more = typeof moreWidth === 'function' ? moreWidth(total - k) : moreWidth;
  const room = k < total ? available - gap - more : available;
  const picked: number[] = [];
  let used = 0;
  for (let i = 0; i < n && picked.length < k; i++) {
    const need = k - picked.length - 1;
    const rest = widths.slice(i + 1).sort((a, b) => a - b);
    const next = used + (picked.length ? gap : 0) + widths[i];
    const after = need ? gap + sumSmallest(need, rest) : 0;
    if (need > rest.length) continue;
    if (next + after <= room || picked.length === 0 && k === 1) {
      picked.push(i);
      used = next;
    }
  }
  return picked.length ? picked : [0];
}
