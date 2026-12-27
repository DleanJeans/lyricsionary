import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { languageKey } from '../constants/languages';
import { isLanguageExcluded, useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { afterPaint } from '../utils/afterPaint';
import { levelUpsHeldUntil, onAnswerUndone, onPointsEarned, onReviewRoundEnd, waitsForReviewDone, type EarnedPoints } from '../utils/earnedPoints';
import { cefrSkills } from '../utils/cefr';
import { averageRow, findLevelUps, isReachedLevels, levelNumber, reachedKey, reviewLevelUps, withoutUp, withReview, type LevelUp, type ReachedLevels } from '../utils/levelUps';
import type { LanguageLevelRows } from '../utils/reviewLevels';
import { persist } from './storageWrites';

/** New CEFR levels (LYR-580): finds them after an answer, remembers them, and queues them for components/LevelUpHost */

const REACHED_KEY = '@lyricsionary_levels_reached';
/** Reached while the app was away, from a quiz notification: shown when it's opened */
export const WAITING_KEY = '@lyricsionary_level_ups_waiting';

/** Answers given together (a line's words, its boosts) are counted together */
const TOGETHER_MS = 350;
/** The answer's bars are full by then (Reveal.tsx) */
const BARS_FULL_MS = 1050;
/** Opening the app, the screen settles first */
const OPENED_MS = 3000;

interface LevelUpState {
  current: LevelUp | null;
  queue: LevelUp[];
}
export const useLevelUps = create<LevelUpState>(() => ({ current: null, queue: [] }));

let reached: ReachedLevels = {};
let loading: Promise<void> | null = null;

/** The levels reached before, read once */
export function loadReachedLevels(): Promise<void> {
  return (loading ??= AsyncStorage.getItem(REACHED_KEY)
    .then((json) => {
      const saved: unknown = json ? JSON.parse(json) : {};
      // What was reached while it was read stays
      if (isReachedLevels(saved)) for (const [key, n] of Object.entries(saved)) reached = { ...reached, [key]: Math.max(n, reached[key] ?? 0) };
    })
    .catch((e) => console.error('Failed to read the levels reached', e)));
}
export const reachedLevels = () => reached;

function keep(next: ReachedLevels) {
  if (next === reached) return;
  reached = next;
  persist(REACHED_KEY, () => JSON.stringify(reached)).catch((e) => console.error('Failed to save the levels reached', e));
}

const excluded = (language: string) => isLanguageExcluded(useStore.getState().excludedLanguages, language);

/** Shows them one after another */
export function showLevelUps(ups: LevelUp[]): void {
  if (!ups.length) return;
  useLevelUps.setState((s) => {
    const [current, ...queue] = [...(s.current ? [s.current] : []), ...s.queue, ...ups];
    return { current, queue };
  });
}

/** The one shown is done: the next, if there is one */
export function levelUpShown(up: LevelUp): void {
  useLevelUps.setState((s) => (s.current === up ? { current: s.queue[0] ?? null, queue: s.queue.slice(1) } : { queue: s.queue.filter((u) => u !== up) }));
}

let batch: { before: Map<string, WordEntry>; after: Map<string, WordEntry>; apart: boolean; at: number } | null = null;
/** What the last answers reached, for Don't count */
let recent: { up: LevelUp; ids: Set<string>; timer?: ReturnType<typeof setTimeout> }[] = [];
const RECENT = 5;

function earned({ before, after, apart }: EarnedPoints) {
  if (!before.length) return;
  if (!batch) {
    batch = { before: new Map(), after: new Map(), apart: false, at: Date.now() };
    setTimeout(() => void loadReachedLevels().then(() => afterPaint(count)), TOGETHER_MS);
  }
  for (const w of before) if (!batch.before.has(w.id)) batch.before.set(w.id, w);
  for (const w of after ?? []) batch.after.set(w.id, w);
  if (apart) batch.apart = true;
}

function count() {
  const answers = batch;
  batch = null;
  if (!answers) return;
  const { words, knownLists } = useStore.getState();
  const was = words.map((w) => answers.before.get(w.id) ?? w);
  // An answer shown but not saved yet counts as it will be
  const now = words.map((w) => (w === answers.before.get(w.id) ? answers.after.get(w.id) ?? w : w));
  const waits = (language: string) => !answers.apart && waitsForReviewDone(languageKey(language));
  const found = findLevelUps(was, now, reached, { lists: knownLists, skip: (l) => excluded(l) || waits(l) });
  // Only written down as reached once Review done, or the end of the round, shows them
  forReview = [...forReview, ...findLevelUps(was, now, reached, { lists: knownLists, skip: (l) => excluded(l) || !waits(l) }).ups];
  keep(found.reached);
  if (!found.ups.length) return;
  if (AppState.currentState === 'background') return void wait(found.ups);
  const ids = new Set(answers.before.keys());
  for (const up of found.ups) {
    const entry: (typeof recent)[number] = { up, ids };
    recent = [...recent.slice(1 - RECENT), entry];
    playWhenFree(entry, answers.at + BARS_FULL_MS);
  }
}

/** Reached during a review still running */
let forReview: LevelUp[] = [];

/** A review left before Review done still celebrates what it reached; one that got there has shown it already */
function roundEnded() {
  const { words, knownLists } = useStore.getState();
  const waiting = forReview;
  forReview = waiting.filter((up) => waitsForReviewDone(languageKey(up.language)));
  for (const up of waiting.filter((u) => !forReview.includes(u))) {
    const { skills, average } = cefrSkills(words, up.language, knownLists);
    const rows = up.rows.filter((r) => {
      const n = levelNumber(r.level);
      const now = [...skills, average].find((p) => p.skill === r.skill);
      return n > (reached[reachedKey(up.language, r.skill)] ?? 0) && !!now && levelNumber(now.level) >= n;
    });
    if (!rows.length) continue;
    keep(rows.reduce((all, r) => ({ ...all, [reachedKey(up.language, r.skill)]: levelNumber(r.level) }), reached));
    showLevelUps([{ ...up, rows }]);
  }
}

/** Once the answer's bars are full, and after a 100% celebration playing over them */
function playWhenFree(entry: (typeof recent)[number], from: number) {
  const left = Math.max(from, levelUpsHeldUntil()) - Date.now();
  if (left <= 0) {
    entry.timer = undefined;
    showLevelUps([entry.up]);
  } else entry.timer = setTimeout(() => playWhenFree(entry, from), left);
}

/** Don't count: its level isn't shown, or goes, and can be reached again */
function undo(id: string) {
  batch?.before.delete(id);
  batch?.after.delete(id);
  for (const entry of recent.filter((r) => r.ids.has(id))) {
    clearTimeout(entry.timer);
    levelUpShown(entry.up);
    keep(withoutUp(reached, entry.up));
    recent = recent.filter((r) => r !== entry);
  }
}

async function wait(ups: LevelUp[]) {
  try {
    const json = await AsyncStorage.getItem(WAITING_KEY);
    const before: unknown = json ? JSON.parse(json) : [];
    await AsyncStorage.setItem(WAITING_KEY, JSON.stringify([...(Array.isArray(before) ? before : []), ...ups]));
  } catch (e) {
    console.error('Failed to keep a new level for later', e);
  }
}

async function showWaiting() {
  try {
    const json = await AsyncStorage.getItem(WAITING_KEY);
    if (!json) return;
    await AsyncStorage.removeItem(WAITING_KEY);
    const ups: unknown = JSON.parse(json);
    if (Array.isArray(ups)) showLevelUps(ups.filter((u): u is LevelUp => typeof u?.language === 'string' && Array.isArray(u.rows) && u.rows.length > 0));
  } catch (e) {
    console.error('Failed to show a level reached while away', e);
  }
}

/** Shows what was reached while the app was away, now and each time it's opened. Returns the stop */
export function watchWaitingLevelUps(): () => void {
  let timer = setTimeout(() => void showWaiting(), OPENED_MS);
  const app = AppState.addEventListener('change', (state) => {
    if (state !== 'active') return;
    clearTimeout(timer);
    timer = setTimeout(() => void showWaiting(), OPENED_MS / 3);
  });
  return () => {
    clearTimeout(timer);
    app.remove();
  };
}

/** What Review done has to celebrate, going by the levels reached before it opened */
export const levelUpsOfReview = (gains: LanguageLevelRows[], before: ReachedLevels): LevelUp[] => reviewLevelUps(gains, before, excluded);

/** Review done has them now: they aren't new again */
export const reviewReached = (gains: LanguageLevelRows[]) => keep(withReview(reached, gains));

/** Celebrated over the whole screen; the others are celebrated where the level is */
export const fillsScreen = (up: LevelUp) => !!averageRow(up);

// From the start, also in the background where a notification's quiz is answered with no screen up
onPointsEarned(earned);
onAnswerUndone(undo);
onReviewRoundEnd(roundEnded);
