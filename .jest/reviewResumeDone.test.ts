vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logSavedAnswer, useStore } from '../src/store/useStore';
import { docId, hashText, mergeReviewProgress, mergeWords, planSync, type SyncRecord } from '../src/services/sync/records';
import { askedCards, askedLines, askedWordOf, reviewPoints } from '../src/utils/reviewDone';
import { beginReviewLog, endReviewLog, loadReviewLogs, logReviewAnswer, resetReviewLogs, reviewDurationLabel, reviewScore, runningReviewLog, saveReviewResult } from '../src/utils/reviewLog';
import { reviewLevelGains } from '../src/utils/reviewLevels';
import { levelMoves } from '../src/utils/reviewGains';
import { goalsMetBy } from '../src/utils/reviewGoal';
import {
  askedBefore, canCarryOn, loadReviewState, pastAndNow, pastOf, restoreRetries, restoreReviewItems, reviewContent, reviewSnapshot, reviewWritesDone, saveReviewProgress, NO_PAST, type ReviewPast, type SavedAnswer,
} from '../src/utils/reviewProgress';
import { movedWords, wordsAtStart } from '../src/utils/reviewRound';
import { hasAnswerAt } from '../src/utils/pendingQuizSaves';
import type { ReviewItem } from '../src/utils/reviewQuiz';
import type { WordEntry } from '../src/types';

const KEY = '@lyricsionary_review_progress';
const START = Date.now() - 60_000;
const word = (id: string, extra: Partial<WordEntry> = {}): WordEntry =>
  ({ id, word: id, language: 'French', pronunciation: `/${id}/`, contexts: [{ context: `la ${id} ici`, definition: `the ${id}`, songId: 's1', occurrence: 1 }], lastLookedUp: 0, ...extra }) as WordEntry;
const words = ['a', 'b', 'c', 'd', 'e'].map((id) => word(id));
const quiz = (w: WordEntry): ReviewItem =>
  ({ entry: w, kind: 'meaning', typeId: 'meaning', quiz: { options: [`the ${w.id}`, 'x', 'y', 'z'], answerIndex: 0 }, line: `la ${w.id} ici`, wordAt: { start: 3, end: 4 }, hint: `the ${w.id} here` }) as unknown as ReviewItem;
const items = words.map(quiz);
const wrong: SavedAnswer = { correct: false, state: { chosen: 1, answeredAt: START + 5 } };
const saveAndLoad = async (review: Parameters<typeof saveReviewProgress>[0]) => {
  saveReviewProgress(review);
  await reviewWritesDone();
  return (await loadReviewState())!;
};
/** Review done's own numbers, as ReviewSession works them out */
const done = (past: ReviewPast, firstTries: ReviewItem[], answers: boolean[]) => {
  const results = [...past.results, ...answers.slice(0, firstTries.length)];
  const retried = [...(past.retried ?? []), ...answers.slice(firstTries.length)];
  const asked = [...askedBefore(past), ...firstTries.map(askedWordOf)];
  return { right: results.filter(Boolean).length, total: results.length, retried, cards: askedCards(asked, results, past.log?.items), lines: askedLines(asked) };
};

beforeEach(async () => {
  resetReviewLogs();
  useStore.setState({ words });
  await AsyncStorage.clear();
});

describe('Review done counts the whole review after it was left half way (LYR-682)', () => {
  it("DJ's review: 5 answered, the last one wrong, left on its result, then only its repeat answered", async () => {
    const kept = { startedAt: START, retries: [], log: { id: 'r', startedAt: START, endedAt: START + 5, items: words.map((w, i) => ({ wordId: w.id, word: w.id, language: 'French', correct: i < 4, points: i < 4 ? 25 : 0, at: START + i })) } };
    const saved = await saveAndLoad(reviewSnapshot(items, [true, true, true, true, false], {}, 4, NO_PAST, undefined, wrong, undefined, kept));
    const left = restoreReviewItems(saved.ids, words, [], { types: saved.types, current: saved.current });
    expect(left.map((i) => i.entry.id)).toEqual(['e']);
    // The shown result is counted once, then its repeat is answered right
    const d = done(pastOf(saved), left, [false, true]);
    expect([d.right, d.total]).toEqual([4, 5]);
    expect(d.retried).toEqual([true]);
    expect(d.cards.map((c) => [c.wordId, c.correct, c.points])).toEqual([['a', true, 25], ['b', true, 25], ['c', true, 25], ['d', true, 25], ['e', false, 0]]);
    expect(d.cards[0]).toMatchObject({ word: 'a', meaning: 'the a', line: 'la a ici', wordAt: { start: 3, end: 4 }, translation: 'the a here', type: 'meaning', target: { songId: 's1', word: 'a', line: 'la a ici', occurrence: 1 } });
  });

  it('left on a repeat: every first try is kept, and only the repeats not asked yet are left', async () => {
    const answers = [true, false, true, false, true, true];
    const saved = await saveAndLoad(reviewSnapshot(items, answers, { 2: 'close', 5: 'hinted' }, 6, NO_PAST, undefined, undefined, undefined, { startedAt: START, retries: [items[1], items[3]] }));
    expect(saved.ids).toEqual([]);
    expect(saved.results).toEqual([true, false, true, false, true]);
    expect(saved.retried).toEqual([true]);
    expect(canCarryOn(saved, [])).toBe(true);
    const past = pastOf(saved);
    expect(restoreRetries(past, words).map((r) => [r.entry.id, r.quiz.options.length])).toEqual([['d', 4]]);
    // The last repeat missed again
    const d = done(past, [], [false]);
    expect([d.right, d.total]).toEqual([3, 5]);
    expect(d.retried).toEqual([true, false]);
    // The bar: five first tries, then both repeats, each in its color
    expect(pastAndNow(past, [false], {})).toEqual({ results: [true, false, true, false, true, true, false], partials: { 2: 'close', 5: 'hinted' } });
  });

  it('left in the middle: a word missed before still comes back at the end', async () => {
    const saved = await saveAndLoad(reviewSnapshot(items, [false, true], {}, 2, NO_PAST, undefined, undefined, undefined, { startedAt: START, retries: [items[0]] }));
    expect(saved.ids).toEqual(['c', 'd', 'e']);
    expect(restoreRetries(pastOf(saved), words).map((r) => r.entry.id)).toEqual(['a']);
    // Left and carried on a second time
    const again = await saveAndLoad(reviewSnapshot(items.slice(2), [true], {}, 1, pastOf(saved), undefined, undefined, undefined, { startedAt: START, retries: restoreRetries(pastOf(saved), words) }));
    const d = done(pastOf(again), items.slice(3), [true, true, true]);
    expect([d.right, d.total, d.retried]).toEqual([4, 5, [true]]);
    expect(d.cards.map((c) => c.wordId)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('left after the last repeat: Review done is still there to show', async () => {
    const saved = await saveAndLoad(reviewSnapshot(items.slice(0, 2), [false, true, true], {}, 3, NO_PAST, undefined, undefined, undefined, { startedAt: START, retries: [items[0]] }));
    expect(canCarryOn(saved, [])).toBe(true);
    expect(done(pastOf(saved), [], [])).toMatchObject({ right: 1, total: 2, retried: [true] });
  });

  it('saved by an older build, a review still opens, with the score of every answer', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ ids: ['e'], types: ['meaning'], results: [true, false, true, true], partials: {}, languages: ['French', 'French', 'French', 'French'], savedAt: Date.now() }));
    const saved = (await loadReviewState())!;
    expect(saved.asked).toBeUndefined();
    const d = done(pastOf(saved), [items[4]], [true]);
    expect([d.right, d.total, d.cards.length]).toEqual([4, 5, 1]);
    // Its words answered from here on are kept, in their places
    const next = reviewSnapshot([items[4]], [true], {}, 1, pastOf(saved), undefined, undefined, undefined, { startedAt: START });
    expect(next.asked!.map((w) => w?.id ?? null)).toEqual([null, null, null, null, 'e']);
    // None left to ask and nothing else kept: nothing to carry on, as before
    await AsyncStorage.setItem(KEY, JSON.stringify({ ids: [], results: [true], savedAt: Date.now() }));
    expect(await loadReviewState()).toBeNull();
  });

  it('leaves out kept parts that are not whole', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ ids: ['e'], results: [true], partials: {}, asked: [{ id: 1 }], retries: [{}], log: { id: 'x' }, moved: [], letters: 3, savedAt: Date.now() }));
    expect(await loadReviewState()).toEqual({ ids: ['e'], types: [undefined], results: [true], partials: {} });
  });
});

describe('levels, goals and points go from where the whole review started (LYR-682)', () => {
  const tick = { correct: true, at: START + 1 };
  const before = [word('a', { masteryLevel: 'Seen', history: [{ at: START - 1000, kind: 'meaning', correct: true }] }), word('b'), word('c')];
  const after = [
    { ...before[0], masteryLevel: 'Recognized', quizTypes: { meaning: tick }, history: [...before[0].history!, { at: START + 1, kind: 'meaning', correct: true }] } as WordEntry,
    { ...before[1], quizTypes: { meaning: tick }, history: [{ at: START + 2, kind: 'meaning', correct: true }] } as WordEntry,
    before[2],
  ];

  it('brings back the words as they were when it started', () => {
    const moved = JSON.parse(JSON.stringify(movedWords(before, after, ['French'])));
    expect(Object.keys(moved)).toEqual(['a', 'b']);
    const start = wordsAtStart(after, moved, START);
    const quizzed = [{ language: 'French', typeId: 'meaning' }, { language: 'French', typeId: 'meaning' }];
    expect(reviewLevelGains(start, after, quizzed)).toEqual(reviewLevelGains(before, after, quizzed));
    expect(reviewLevelGains(start, after, quizzed)[0].points).toBe(50);
    expect(levelMoves(start, after, new Set(['a', 'b']))).toEqual({ up: 1, down: 0 });
    expect(goalsMetBy(start, after, ['French'], { french: 2 }, [], Date.now())).toEqual(goalsMetBy(before, after, ['French'], { french: 2 }, [], Date.now()));
    // Left again: the same words, with nothing counted from the second start
    expect(movedWords(start, after, ['French'], moved)).toEqual(moved);
  });

  it('leaves out other languages, words edited without moving, and words saved since', () => {
    const now = [{ ...after[0], language: 'German' }, { ...before[1], pronunciation: '/x/' }, before[2]] as WordEntry[];
    expect(movedWords(before, now, ['French'])).toEqual({});
    expect(wordsAtStart([...before, word('new', { savedAt: START + 5 })], {}, START)).toEqual(before);
  });
});

describe('Review history has the review once, whole (LYR-682)', () => {
  const at = (wordId: string, t: number, correct = true) => ({ wordId, word: wordId, language: 'French', correct, at: t, points: correct ? 25 : 0 });

  it('goes on in the same log after it was left, without the time it was left for', async () => {
    const now = Date.now();
    beginReviewLog();
    await logReviewAnswer(at('a', now - 7_200_000));
    await logReviewAnswer(at('b', now - 7_140_000));
    const log = JSON.parse(JSON.stringify(runningReviewLog()));
    endReviewLog();
    beginReviewLog(log);
    await logReviewAnswer(at('c', Date.now() + 60_000, false));
    endReviewLog();
    saveReviewResult({ retries: { right: 1, total: 1 } }, askedLines(items.map(askedWordOf)));
    const logs = await loadReviewLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0].items.map((i) => [i.wordId, i.line])).toEqual([['a', 'la a ici'], ['b', 'la b ici'], ['c', 'la c ici']]);
    expect(reviewScore(logs[0])).toEqual({ right: 2, wrong: 1, total: 3 });
    expect(reviewPoints(logs[0].items)).toBe(50);
    expect(logs[0].result?.retries).toEqual({ right: 1, total: 1 });
    expect(reviewDurationLabel(logs[0])).toBe('2 min');
  });

  it('on a second device, its history gets the whole review, and no answer twice', async () => {
    const log = { id: 'r', startedAt: START, endedAt: START + 2, items: [at('a', START + 1), at('b', START + 2)] };
    beginReviewLog(log);
    await loadReviewLogs();
    await logReviewAnswer(at('b', START + 2));
    await logReviewAnswer(at('c', START + 3));
    endReviewLog();
    const logs = await loadReviewLogs();
    expect(logs.map((l) => [l.id, l.items.map((i) => i.wordId)])).toEqual([['r', ['a', 'b', 'c']]]);
    // What was handed over stays as it was
    expect(log.items).toHaveLength(2);
  });
});

describe('the same review on two devices (LYR-682)', () => {
  const part = (asked: number, answers: boolean[], retries: ReviewItem[] = []) => ({ ...reviewSnapshot(items, answers, {}, asked, NO_PAST, undefined, undefined, undefined, { startedAt: START, retries }), savedAt: START + asked });
  const text = (r: object) => JSON.parse(JSON.stringify(r));

  it('the device that got further keeps it, also once only repeats are left', () => {
    const phone = text(part(5, [true, true, true, true, false], [items[4]]));
    const web = { ...text(part(2, [true, true])), savedAt: START + 9999 };
    expect(mergeReviewProgress(web, phone)).toBe('remote');
    expect(mergeReviewProgress(phone, web)).toBe('local');
    const further = text(part(6, [true, true, true, true, false, true], [items[4]]));
    expect(mergeReviewProgress({ ...phone, savedAt: START + 9999 }, further)).toBe('remote');
  });

  it('a review with only repeats left is never taken for another one', () => {
    const left = text(part(5, [true, true, true, true, false], [items[4]]));
    const other = text({ ...reviewSnapshot(items, [], {}, 0, NO_PAST, undefined, undefined, undefined, { startedAt: START + 50 }), savedAt: START + 50 });
    expect(mergeReviewProgress(left, other)).toBe('remote');
    expect(mergeReviewProgress(other, left)).toBe('local');
    // One of them saved by an older build, which keeps no start
    const { startedAt: _s, ...old } = text(part(2, [true, true]));
    expect(mergeReviewProgress({ ...old, savedAt: START + 9999 }, left)).toBe('remote');
    expect(mergeReviewProgress({ ...old, ids: ['x', 'y'], savedAt: START + 9999 }, left)).toBe('local');
  });

  it('carried on here, it is saved again as it came, so the devices do not keep sending it', async () => {
    const kept = {
      startedAt: START, retries: [items[1]], moved: { a: { masteryLevel: 'Seen' as const } }, letters: { results: [{ letter: 'ж', right: true, known: false }], startedAt: START - 9 },
      log: { id: 'r', startedAt: START, endedAt: START + 2, items: [{ wordId: 'a', word: 'a', language: 'French', correct: true, at: START + 1 }] },
    };
    const sent = reviewSnapshot(items, [true, false, true], { 0: 'hinted' }, 3, NO_PAST, undefined, undefined, undefined, kept);
    const came = await saveAndLoad(sent);
    const past = pastOf(came);
    const left = restoreReviewItems(came.ids, words, [], { types: came.types, current: came.current });
    beginReviewLog(past.log);
    const again = reviewSnapshot(left, [], {}, 0, past, undefined, undefined, undefined, { ...past, retries: restoreRetries(past, words), log: runningReviewLog() });
    const plain = (r: object) => { const { types: _t, ...rest } = JSON.parse(reviewContent(JSON.stringify(r))!); return rest; };
    expect(plain(again)).toEqual(plain(sent));
    endReviewLog();
  });

  it('a sync brings the whole review to the other device', () => {
    const rec = (r: object): SyncRecord => ({ kind: 'key', id: 'review_progress', data: JSON.stringify(r) });
    const [before, theirs] = [rec(part(1, [true])), rec(part(3, [true, false, true], [items[1]]))];
    const plan = planSync([before], [theirs], { [docId('key', 'review_progress')]: hashText(before.data) });
    expect(JSON.parse(plan.apply[0].data!).asked.map((w: { id: string }) => w.id)).toEqual(['a', 'b', 'c']);
  });

  it('an answer both devices save is one answer, with its points once', async () => {
    const at = START + 10;
    const saveIt = async () => {
      useStore.setState({ words });
      await useStore.getState().recordQuizAnswer('a', 'meaning', true, 1, false, 'meaning', undefined, 0, { at });
      return useStore.getState().words.find((w) => w.id === 'a')!;
    };
    const [phone, web] = [await saveIt(), await saveIt()];
    const merged = mergeWords(phone, web);
    expect(merged.history!.filter((e) => typeof e.correct === 'boolean')).toHaveLength(1);
    expect(merged.quizTypes).toEqual(phone.quizTypes);
    // It came with the sync before this device's turn to save it
    expect(hasAnswerAt(merged, at)).toBe(true);
    expect(hasAnswerAt(merged, at + 1)).toBe(false);
    beginReviewLog();
    logSavedAnswer(words[0], merged, at);
    logSavedAnswer(words[0], merged, at);
    await new Promise((r) => setTimeout(r, 0));
    const log = runningReviewLog()!;
    expect(log.items.map((i) => [i.wordId, i.correct, i.points])).toEqual([['a', true, 25]]);
    endReviewLog();
  });
});
