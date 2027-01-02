import AsyncStorage from '@react-native-async-storage/async-storage';
import { notifyStored } from '../services/storageWrites';
import { resumedReviewItem, type ReviewItem, type ReviewSong, type ReviewWay } from './reviewQuiz';
import { SKILLS, type Skill } from './skills';
import type { SayItState } from './sayLine';
import { savedTarget, type LevelTarget } from './levelReview';
import type { WordEntry } from '../types';
import { seenLinesOf, type SeenLine } from './quickBonus';
import { askedWordOf, type AskedWord } from './reviewDone';
import type { RunningReviewLog } from './reviewLog';
import type { WordAtStart } from './reviewRound';

const KEY = '@lyricsionary_review_progress';
/** A review left this long ago starts over as a normal launch review */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** A right answer that was only partly right (accents off, or hinted), which the bar colors differently */
export type PartlyRight = 'close' | 'hinted';

/** How the words answered before a reload went, in order, for the bar's segments */
export interface ReviewPast {
  /** Bonus Speaking was turned off for the rest of this review (LYR-671) */
  noSayBonus?: boolean;
  results: boolean[];
  /** Which right answers were only partly right, by position in results */
  partials: Record<number, PartlyRight>;
  /** The language of each answered word, by position in results, so a mixed review's language pills keep their counts and order */
  languages?: string[];
  /** The lines the answered quizzes showed, whose words get no Quick Bonus */
  seen?: SeenLine[];
  /** Each answered word as Review done shows it, by position in results; null where it isn't known (saved before LYR-682) */
  asked?: (AskedWord | null)[];
  /** Missed words' quizzes still to ask once more at the end, and how the ones asked went */
  retries?: SavedQuiz[];
  retried?: boolean[];
  /** When the round started, which also tells it from any other review */
  startedAt?: number;
  /** The words it moved, as they were then (reviewRound.ts) */
  moved?: Record<string, WordAtStart>;
  /** Its log so far, which it goes on in */
  log?: RunningReviewLog;
  /** The letters asked just before its words (LYR-611) */
  letters?: LettersAsked;
}

/** How a round of letters went (LetterResults) */
export interface LettersAsked {
  results: { letter: string; right: boolean; known: boolean }[];
  startedAt: number;
}

/** What a round keeps besides its answers, for Review done after it's carried on (LYR-682) */
export interface RoundKept extends Pick<ReviewPast, 'startedAt' | 'moved' | 'log' | 'letters'> {
  /** The missed words' quizzes, in order, the ones asked again already too */
  retries?: Partial<ReviewItem>[];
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
  /** The step of a level it goes on until (LYR-591) */
  until?: LevelTarget;
  /** The question on screen, as it was built (its line, options and order), so a reload shows that same quiz */
  current?: SavedQuiz;
}

/**
 * The shown quiz's answer, when the reload came while its result was on screen (LYR-165): the review comes
 * back to that result, counted once, instead of going on to the next quiz
 */
export interface SavedAnswer {
  correct: boolean;
  partial?: PartlyRight;
  /** The quiz's own result state (WordQuiz's restoreRef state): its options, the pick or typed text, the verdict, the points */
  state: Record<string, unknown>;
  /** Hints taken before the answer, and whether a typed quiz was switched to picking from 4 */
  hints?: number;
  pickSwitched?: boolean;
  /** Its bonus Speaking quiz and Say the whole line, as they were left (LYR-417) */
  sayIt?: SayItState;
}

/** A built quiz without its word (found again by `entryId`), for keeping it across a reload */
export type SavedQuiz = Omit<ReviewItem, 'entry' | 'target' | 'lineTyping' | 'resumedAnswer'> & {
  entryId: string;
  target?: Omit<NonNullable<ReviewItem['target']>, 'entry'>;
  /** Its answer, when it was answered and its result was showing */
  answer?: SavedAnswer;
};

/** The quiz as it can be remembered, or undefined for one that can't be (a whole-line typing quiz) */
export function savedQuizOf(item: Partial<ReviewItem> | undefined): SavedQuiz | undefined {
  if (!item?.entry || !item.quiz || item.lineTyping) return undefined;
  const { entry, target, lineTyping, restored, resumedAnswer, ...rest } = item as ReviewItem;
  const { entry: _entry, ...targetRest } = target ?? ({} as NonNullable<ReviewItem['target']>);
  return JSON.parse(JSON.stringify({ ...rest, entryId: entry.id, ...(target ? { target: targetRest } : {}) }));
}

/** The remembered quiz as an item again, with the word it was built for; null if that word is gone */
export function quizFromSaved(saved: SavedQuiz, entry: WordEntry | undefined): ReviewItem | null {
  if (!entry || entry.id !== saved.entryId) return null;
  const { entryId, target, answer, ...rest } = saved;
  return { ...rest, entry, restored: true, ...(target ? { target: { ...target, entry } } : {}), ...(answer ? { resumedAnswer: answer } : {}) } as ReviewItem;
}

/**
 * The running review as it should be remembered: the first tries still to ask, and how the `asked` ones
 * went, after the ones from before a reload (`past`). With `shownAnswer`, the quiz after the asked ones is
 * answered and its result is showing: it stays first, with its answer, so a reload shows that result.
 * Past the first tries, `asked` goes on into the missed words asked once more (`kept.retries`).
 */
export function reviewSnapshot(
  firstTries: { entry: Pick<ReviewItem['entry'], 'id' | 'language'>; typeId?: ReviewItem['typeId']; line?: string }[],
  answers: boolean[],
  partials: Record<number, PartlyRight>,
  asked: number,
  past: ReviewPast = NO_PAST,
  skills?: readonly Skill[],
  shownAnswer?: SavedAnswer,
  until?: LevelTarget,
  kept: RoundKept = {}
): SavedReview {
  const done = Math.min(asked, firstTries.length, answers.length);
  const results = [...past.results, ...answers.slice(0, done)];
  const all: Record<number, PartlyRight> = { ...past.partials };
  const retriesAsked = Math.max(0, Math.min(asked, answers.length) - firstTries.length);
  const retried = [...(past.retried ?? []), ...answers.slice(firstTries.length, firstTries.length + retriesAsked)];
  const retries = (kept.retries ?? []).slice(retriesAsked).flatMap((r) => savedQuizOf(r) ?? []);
  for (const [k, v] of Object.entries(partials)) if (Number(k) < done + retriesAsked) all[Number(k) + answeredBefore(past)] = v;
  const askedWords = [...askedBefore(past), ...firstTries.slice(0, done).map((t) => askedWordOf(t as ReviewItem))];
  const languages = [...pastLanguages(past), ...firstTries.slice(0, done).map((i) => i.entry.language ?? '')];
  const left = firstTries.slice(done);
  const seen = [...(past.seen ?? []), ...seenLinesOf(firstTries.slice(0, done))];
  const quiz = savedQuizOf(left[0] as Partial<ReviewItem>);
  const current = quiz && shownAnswer ? { ...quiz, answer: JSON.parse(JSON.stringify(shownAnswer)) } : quiz;
  return { ids: left.map((i) => i.entry.id), types: left.map((i) => i.typeId), results, partials: all, languages, ...(seen.length ? { seen } : {}), ...(skills ? { skills: [...skills] } : {}), ...(until ? { until } : {}), ...(current ? { current } : {}), ...(past.noSayBonus ? { noSayBonus: true } : {}),
    ...(askedWords.some(Boolean) ? { asked: askedWords } : {}),
    ...(retries.length ? { retries } : {}),
    ...(retried.length ? { retried } : {}),
    ...(kept.startedAt !== undefined ? { startedAt: kept.startedAt } : {}),
    ...(kept.moved && Object.keys(kept.moved).length ? { moved: kept.moved } : {}),
    ...(kept.log ? { log: kept.log } : {}),
    ...(kept.letters ? { letters: kept.letters } : {}),
  };
}

/** How many quizzes of the review were answered before it was carried on: its first tries, then the missed words asked again */
export const answeredBefore = (past: ReviewPast): number => past.results.length + (past.retried?.length ?? 0);

/** Each earlier answer's word, null where it isn't known */
export const askedBefore = (past: ReviewPast): (AskedWord | null)[] => past.results.map((_, i) => past.asked?.[i] ?? null);

/** What a saved review says of its answered words, as the review carried on starts from */
export function pastOf({ ids: _ids, types: _types, skills: _skills, until: _until, current: _current, ...past }: SavedReview): ReviewPast {
  return past;
}

/** Whether a saved review can go on: with quizzes left (`items`) or missed words to ask again, or with only its Review done left to show */
export const canCarryOn = (saved: SavedReview, items: readonly unknown[]): boolean => items.length > 0 || !!saved.retries?.length || (!saved.ids.length && saved.results.length > 0);

/** The language of each earlier answer, '' where it isn't known (saved before languages were kept) */
export function pastLanguages(past: ReviewPast): string[] {
  return past.results.map((_, i) => past.languages?.[i] ?? '');
}

/**
 * Each language's words answered out of the whole review's, in the order the languages first come up: the
 * answers from before a reload count too, so the pills read the same after one
 */
export function languageProgress(past: ReviewPast, firstTries: { entry: { language?: string } }[], answered: number): [string, number, number][] {
  const rows: [string, number, number][] = [];
  const add = (lang: string, done: boolean) => {
    if (!lang) return;
    let row = rows.find((r) => r[0] === lang);
    if (!row) rows.push((row = [lang, 0, 0]));
    row[2]++;
    if (done) row[1]++;
  };
  pastLanguages(past).forEach((lang) => add(lang, true));
  firstTries.forEach((it, n) => add(it.entry.language ?? '', n < answered));
  return rows;
}

/** The bar of a review carried on after a reload: the earlier answers, right or wrong, then this part's */
export function pastAndNow(past: ReviewPast, answers: boolean[], partials: Record<number, PartlyRight>): ReviewPast {
  const shifted = Object.fromEntries(Object.entries(partials).map(([k, v]) => [Number(k) + answeredBefore(past), v]));
  return { results: [...past.results, ...(past.retried ?? []), ...answers], partials: { ...past.partials, ...shifted } };
}

/** The storage key's name as cloud sync knows it (it syncs, so a review left on one device carries on on another, LYR-204) */
export const REVIEW_PROGRESS_SYNC_ID = 'review_progress';

// Saves and clears run one after another, so a clear never lands before an earlier save
let writes: Promise<void> = Promise.resolve();
const queue = (step: () => Promise<void>) => {
  writes = writes.then(step).catch(() => {});
};

/** The saved review's text without when it was saved, keys sorted, to tell whether anything moved */
export function reviewContent(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const { savedAt, ...rest } = JSON.parse(raw);
    const sorted = (v: unknown): unknown =>
      Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sorted((v as Record<string, unknown>)[k])])) : v;
    return JSON.stringify(sorted(rest));
  } catch {
    return null;
  }
}

/**
 * Remembers the running review. Saving the same review again (a reload or a review taken over from another
 * device drawing it again) keeps the stored text and its time as they are, so the time stays the time the
 * review last moved: cloud sync keeps the review that moved last when two devices both changed it (LYR-204)
 */
export function saveReviewProgress(review: SavedReview) {
  const text = JSON.stringify({ ...review, done: review.results.length });
  queue(async () => {
    const before = await AsyncStorage.getItem(KEY);
    if (before !== null && reviewContent(before) === reviewContent(text)) return;
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(text), savedAt: Date.now() }));
    notifyStored(KEY);
  });
}

export function clearReviewProgress() {
  queue(async () => {
    if ((await AsyncStorage.getItem(KEY)) === null) return;
    await AsyncStorage.removeItem(KEY);
    notifyStored(KEY);
  });
}

/** Waits for the saves and clears asked for so far */
export const reviewWritesDone = () => writes;

const isPartlyRight = (v: unknown): v is PartlyRight => v === 'close' || v === 'hinted';

const isSpot = (v: any) => v === undefined || (typeof v?.start === 'number' && typeof v.end === 'number');
const isAskedWord = (v: any): v is AskedWord =>
  typeof v?.id === 'string' && typeof v.word === 'string' && typeof v.language === 'string' && isSpot(v.wordAt) && (v.graded === undefined || (Array.isArray(v.graded) && v.graded.every((g: any) => typeof g?.id === 'string' && isSpot(g.wordAt))));
const isRunningLog = (v: any): v is RunningReviewLog =>
  typeof v?.id === 'string' && typeof v.startedAt === 'number' && typeof v.endedAt === 'number' && Array.isArray(v.items) && v.items.every((i: any) => typeof i?.wordId === 'string' && typeof i.word === 'string' && typeof i.language === 'string');
const isLettersAsked = (v: any): v is LettersAsked => typeof v?.startedAt === 'number' && Array.isArray(v.results) && v.results.every((r: any) => typeof r?.letter === 'string');

/** What Review done needs of the answered words; any part that isn't whole is left out, e.g. by an older build */
function loadKept(saved: any, answered: number): Partial<ReviewPast> {
  const asked = Array.isArray(saved.asked) && saved.asked.length === answered ? saved.asked.map((w: unknown) => (isAskedWord(w) ? w : null)) : [];
  const retries = loadRetries(saved);
  const retried = Array.isArray(saved.retried) ? saved.retried.map((r: unknown) => r === true) : [];
  return {
    ...(asked.some(Boolean) ? { asked } : {}),
    ...(retries.length ? { retries } : {}),
    ...(retried.length ? { retried } : {}),
    ...(typeof saved.startedAt === 'number' ? { startedAt: saved.startedAt } : {}),
    ...(saved.moved && typeof saved.moved === 'object' && !Array.isArray(saved.moved) ? { moved: saved.moved } : {}),
    ...(isRunningLog(saved.log) ? { log: saved.log } : {}),
    ...(isLettersAsked(saved.letters) ? { letters: saved.letters } : {}),
  };
}

const loadRetries = (saved: any): SavedQuiz[] => (Array.isArray(saved.retries) ? saved.retries.filter((q: any) => typeof q?.entryId === 'string' && Array.isArray(q.quiz?.options)) : []);

/** The missed words' quizzes still to ask once more, those whose word is still saved */
export function restoreRetries(past: ReviewPast | undefined, words: WordEntry[]): ReviewItem[] {
  if (!past?.retries?.length) return [];
  const byId = new Map(words.map((w) => [w.id, w]));
  return past.retries.flatMap((q) => quizFromSaved(q, byId.get(q.entryId)) ?? []);
}

const isSavedAnswer = (v: any): v is SavedAnswer =>
  !!v && typeof v === 'object' && typeof v.correct === 'boolean' && !!v.state && typeof v.state === 'object' && (v.partial === undefined || isPartlyRight(v.partial));

/** The answer as the review counts it: right or wrong, and partly right where it was (LYR-165) */
export function resumedAnswerOf(item: Pick<ReviewItem, 'resumedAnswer'> | undefined): SavedAnswer | undefined {
  return isSavedAnswer(item?.resumedAnswer) ? item!.resumedAnswer : undefined;
}

/** The remembered review, or null when there is none or it's too old */
export async function loadReviewState(now = Date.now()): Promise<SavedReview | null> {
  try {
    await writes;
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    const { ids, savedAt } = saved;
    // With no first try left, there may be missed words to ask again, or only its Review done to show (LYR-682)
    const goesOn = Array.isArray(ids) && (ids.length > 0 || loadRetries(saved).length > 0 || (typeof saved.startedAt === 'number' && Array.isArray(saved.results) && saved.results.length > 0));
    if (!goesOn || typeof savedAt !== 'number' || now - savedAt > MAX_AGE_MS) return null;
    const types: unknown[] = Array.isArray(saved.types) ? saved.types : [];
    const kept = ids.flatMap((id: unknown, i: number) => (typeof id === 'string' ? [{ id, type: typeof types[i] === 'string' ? (types[i] as string) : undefined }] : []));
    // Saved before the answers were kept: only how many were answered, shown as right
    const results: boolean[] = Array.isArray(saved.results)
      ? saved.results.map((r: unknown) => r === true)
      : Array<boolean>(typeof saved.done === 'number' && saved.done > 0 ? Math.floor(saved.done) : 0).fill(true);
    const partials: Record<number, PartlyRight> = {};
    const answered = results.length + (Array.isArray(saved.retried) ? saved.retried.length : 0);
    if (saved.partials && typeof saved.partials === 'object') {
      for (const [k, v] of Object.entries(saved.partials)) if (isPartlyRight(v) && Number(k) >= 0 && Number(k) < answered) partials[Number(k)] = v;
    }
    const languages = Array.isArray(saved.languages) && saved.languages.length === results.length && saved.languages.every((l: unknown) => typeof l === 'string') ? (saved.languages as string[]) : undefined;
    const seen: SeenLine[] = Array.isArray(saved.seen) ? saved.seen.filter((s: any) => typeof s?.line === 'string' && typeof s.language === 'string') : [];
    const skills: Skill[] = Array.isArray(saved.skills) ? saved.skills.filter((s: unknown): s is Skill => SKILLS.includes(s as Skill)) : [];
    const until = savedTarget(saved.until);
    const quiz = saved.current && typeof saved.current === 'object' && typeof saved.current.entryId === 'string' && saved.current.quiz ? (saved.current as SavedQuiz) : undefined;
    const current = quiz && quiz.answer !== undefined && !isSavedAnswer(quiz.answer) ? (({ answer, ...rest }) => rest)(quiz) : quiz;
    return { ids: kept.map((k) => k.id), types: kept.map((k) => k.type), results, partials, ...(languages ? { languages } : {}), ...(seen.length ? { seen } : {}), ...(skills.length ? { skills } : {}), ...(until ? { until } : {}), ...(current ? { current } : {}), ...(saved.noSayBonus === true ? { noSayBonus: true } : {}), ...loadKept(saved, results.length) };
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
  { types = [], skills, current }: { types?: (string | undefined)[]; skills?: readonly Skill[]; current?: SavedQuiz } = {},
  build: typeof resumedReviewItem = resumedReviewItem
): ReviewItem[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  const counts = new Map<ReviewWay, number>();
  const items: ReviewItem[] = [];
  ids.forEach((id, i) => {
    const entry = byId.get(id);
    // The question that was on screen comes back as it was built, not as a new quiz for the same word
    const item = (i === 0 && current ? quizFromSaved(current, entry) : null) ?? (entry ? build(entry, types[i], words, songs, counts, skills) : null);
    if (item) items.push(item);
  });
  return items;
}
