vi.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      setItem: async (k: string, v: string) => void store.set(k, v),
      getItem: async (k: string) => store.get(k) ?? null,
      removeItem: async (k: string) => void store.delete(k),
    },
  };
});
import AsyncStorage from '@react-native-async-storage/async-storage';
import fs from 'node:fs';
import path from 'node:path';
import type { WordEntry } from '../src/types';
import { loadReviewState, restoreReviewItems, resumedAnswerOf, reviewSnapshot, saveReviewProgress, NO_PAST, type SavedAnswer } from '../src/utils/reviewProgress';
import type { ReviewItem } from '../src/utils/reviewQuiz';
import { answerReachedWord, flushPendingQuizSaves, pendingQuizSaves } from '../src/utils/pendingQuizSaves';

const a = { id: 'a', word: 'che', language: 'Italian' } as WordEntry;
const b = { id: 'b', word: 'due', language: 'Italian' } as WordEntry;
const shown = { entry: a, kind: 'meaning', quiz: { options: ['how', 'even', 'two', 'that'], answerIndex: 3 }, typeId: 'meaning-picked' } as unknown as ReviewItem;
const next = { entry: b, kind: 'meaning', typeId: 'lyric-typed' } as unknown as ReviewItem;
const answer: SavedAnswer = {
  correct: false,
  state: { quiz: shown.quiz, chosen: 1, typedResult: null, before: null, predicted: { ...a, masteryLevel: 'Seen' }, unanswered: a, answeredAt: 1000 },
  hints: 1,
  pickSwitched: true,
};
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('a reload while a review quiz shows its result comes back to that result (LYR-165)', () => {
  beforeEach(async () => {
    await AsyncStorage.removeItem('@lyricsionary_review_progress');
  });

  it('keeps the answered quiz first, with its answer, and leaves it out of the answers before', () => {
    const snap = reviewSnapshot([shown, next], [false], {}, 0, { results: [true], partials: {} }, undefined, answer);
    expect(snap.ids).toEqual(['a', 'b']);
    expect(snap.results).toEqual([true]);
    expect(snap.current?.entryId).toBe('a');
    expect(snap.current?.answer).toEqual(answer);
    // Without the answer, as before: the answered quiz counts and the next one is first
    const plain = reviewSnapshot([shown, next], [false], {}, 1, { results: [true], partials: {} });
    expect(plain.ids).toEqual(['b']);
    expect(plain.results).toEqual([true, false]);
    expect(plain.current?.answer).toBeUndefined();
  });

  it('brings the quiz back after a reload with its answer, its options and the count of the ones before', async () => {
    saveReviewProgress(reviewSnapshot([shown, next], [false], {}, 0, NO_PAST, undefined, answer));
    await flush();
    const loaded = (await loadReviewState())!;
    expect(loaded.results).toEqual([]);
    const build = vi.fn((e: WordEntry) => ({ entry: e, kind: 'meaning', quiz: { options: ['x'], answerIndex: 0 } }) as unknown as ReviewItem);
    const items = restoreReviewItems(loaded.ids, [a, b], [], { types: loaded.types, current: loaded.current }, build);
    expect(items.map((i) => i.entry.id)).toEqual(['a', 'b']);
    expect(items[0].quiz.options).toEqual(['how', 'even', 'two', 'that']);
    expect(resumedAnswerOf(items[0])).toEqual(answer);
    expect(items[0]).not.toHaveProperty('answer');
    expect(resumedAnswerOf(items[1])).toBeUndefined();
  });

  it('drops an answer that is not whole, and shows the quiz unanswered', async () => {
    const snap = reviewSnapshot([shown, next], [false], {}, 0, NO_PAST);
    await AsyncStorage.setItem('@lyricsionary_review_progress', JSON.stringify({ ...snap, current: { ...snap.current, answer: { correct: 'yes' } }, savedAt: Date.now() }));
    const loaded = (await loadReviewState())!;
    expect(loaded.current?.answer).toBeUndefined();
    expect(loaded.current?.entryId).toBe('a');
  });

  it('a remembered quiz kept again leaves out the answer it came back with', () => {
    const items = restoreReviewItems(['a'], [a], [], { current: reviewSnapshot([shown], [false], {}, 0, NO_PAST, undefined, answer).current });
    const again = reviewSnapshot(items, [], {}, 0, NO_PAST);
    expect(again.current?.answer).toBeUndefined();
  });

  it('tells whether the answer reached the word before the reload', () => {
    expect(answerReachedWord({ history: [{ at: 500, correct: true }] }, 1000)).toBe(false);
    expect(answerReachedWord({ history: [{ at: 1200, correct: false }] }, 1000)).toBe(true);
    expect(answerReachedWord({ history: [{ at: 1200, level: 'Seen' }] }, 1000)).toBe(false);
    expect(answerReachedWord({}, 1000)).toBe(false);
    // An answer kept without a time is taken as saved, so it isn't saved twice
    expect(answerReachedWord({}, undefined)).toBe(true);
  });

  it('a reload first saves answers still waiting, and waits for them', async () => {
    let saved = false;
    const run = () => new Promise<void>((r) => setTimeout(() => ((saved = true), r()), 5));
    pendingQuizSaves.add(run);
    await flushPendingQuizSaves();
    expect(saved).toBe(true);
    pendingQuizSaves.delete(run);
  });

  it('the review, the quiz and both reloads are wired up', () => {
    const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const review = read('src/components/ReviewSession.tsx');
    expect(review).toMatch(/reviewSnapshot\(shownTries, answers, partials, answer \? index : askedBefore, keptPast, skills, answer, until, kept\)/);
    expect(review).toMatch(/onRestoreChange=\{onQuizStateChange\}/);
    expect(review).toMatch(/useState<boolean\[\]>\(\(\) => \(resumed \? \[resumed\.answer\.correct\] : \[\]\)\)/);
    expect(review).toMatch(/fromReload: true/);
    const quiz = read('src/components/WordQuiz.tsx');
    expect(quiz).toMatch(/saved\?\.fromReload/);
    expect(quiz).toMatch(/return recordQuizAnswer\(/);
    const ota = read('src/utils/otaResume.ts');
    expect(ota.indexOf('await flushPendingQuizSaves()')).toBeGreaterThan(-1);
    expect(ota.indexOf('await flushPendingQuizSaves()')).toBeLessThan(ota.indexOf('await flushWrites()'));
    const version = read('src/components/VersionInfo.tsx');
    expect(version).toMatch(/const saveBeforeReload = async \(\) => \{\s*try \{\s*await flushPendingQuizSaves\(\);\s*await flushWrites\(\);/);
    expect(version).toMatch(/await saveBeforeReload\(\);\s*window\.location\.reload\(\)/);
    expect(version).toMatch(/handleRestart = async \(\) => \{\s*await saveBeforeReload\(\);/);
  });
});
