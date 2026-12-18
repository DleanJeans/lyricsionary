import { useStore } from '../src/store/useStore';
import {
  allReviews,
  beginReviewLog,
  endReviewLog,
  groupReviewsByDay,
  loadReviewLogs,
  logReviewAnswer,
  rebuildReviews,
  resetReviewLogs,
  reviewDayLabel,
  reviewDurationLabel,
  reviewLanguages,
  reviewScore,
  scoreTone,
  timesAskedThisWeek,
  chipsPicked,
  chipsThatFit,
  unlogReviewAnswer,
} from '../src/utils/reviewLog';
import type { WordEntry, WordEvent } from '../src/types';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));

const MIN = 60 * 1000;
const word = (id: string, history: WordEvent[] = []): WordEntry => ({
  id,
  word: id,
  language: 'fr',
  pronunciation: '',
  contexts: [],
  lastLookedUp: 0,
  history,
});
const answer = (at: number, correct = true): WordEvent => ({ at, kind: 'meaning', correct, type: 'meaning' });
const item = (wordId: string, at: number, correct = true) => ({ wordId, word: wordId, language: 'fr', correct, at });

describe('review history (LYR-67)', () => {
  beforeEach(() => resetReviewLogs());

  it('saves answers only while a review round is running, one log per round', async () => {
    await logReviewAnswer(item('a', 1)); // a notification quiz, outside a review
    expect(await loadReviewLogs()).toEqual([]);
    beginReviewLog();
    await logReviewAnswer(item('a', 10));
    await logReviewAnswer(item('b', 20, false));
    endReviewLog();
    beginReviewLog();
    await logReviewAnswer(item('c', 30));
    endReviewLog();
    const logs = await loadReviewLogs();
    expect(logs.map((l) => l.items.map((i) => i.wordId))).toEqual([['c'], ['a', 'b']]);
    expect(logs[1]).toMatchObject({ startedAt: 10, endedAt: 20 });
    expect(reviewScore(logs[1])).toEqual({ right: 1, wrong: 1, total: 2 });
  });

  it('keeps a word once per round and takes an undone answer back out', async () => {
    beginReviewLog();
    await logReviewAnswer(item('a', 10));
    await logReviewAnswer(item('a', 11, false));
    await logReviewAnswer(item('b', 12));
    unlogReviewAnswer('b');
    const logs = await loadReviewLogs();
    expect(logs[0].items).toEqual([item('a', 10)]);
    unlogReviewAnswer('a');
    expect(await loadReviewLogs()).toEqual([]);
  });

  it('counts a word once in a rebuilt review, by its first answer (LYR-96)', () => {
    const t0 = 1_000_000;
    const words = [word('a', [answer(t0, false), answer(t0 + MIN, true)]), word('b', [answer(t0 + 2 * MIN)])];
    const [review] = rebuildReviews(words);
    expect(review.items.map((i) => [i.wordId, i.correct])).toEqual([['a', false], ['b', true]]);
    expect(review.endedAt).toBe(t0 + 2 * MIN);
    expect(reviewScore(review)).toEqual({ right: 1, wrong: 1, total: 2 });
    expect(reviewLanguages(review)).toEqual([['fr', 2]]);
  });

  it('rebuilds older reviews from answers less than 10 minutes apart', () => {
    const words = [word('a', [answer(0), answer(60 * MIN)]), word('b', [answer(5 * MIN, false), { at: 6 * MIN, level: 'Known' }])];
    const rebuilt = rebuildReviews(words);
    expect(rebuilt.map((r) => r.items.map((i) => i.wordId))).toEqual([['a'], ['a', 'b']]);
    expect(rebuilt.every((r) => r.rebuilt)).toBe(true);
    expect(rebuilt[1].items[1].correct).toBe(false);
  });

  it('only rebuilds answers from before the first saved review', () => {
    const words = [word('a', [answer(0), answer(100 * MIN)])];
    const saved = [{ id: 's', startedAt: 100 * MIN, endedAt: 100 * MIN, items: [{ ...item('a', 100 * MIN), points: 25 }] }];
    const all = allReviews(saved, words);
    expect(all.map((r) => [r.id, !!r.rebuilt])).toEqual([['s', false], ['rebuilt-0', true]]);
  });

  it('labels days and durations, and colors the score', () => {
    const now = new Date(2026, 11, 11, 21, 0).getTime();
    expect(reviewDayLabel(new Date(2026, 11, 11, 8, 0).getTime(), now)).toBe('Today');
    expect(reviewDayLabel(new Date(2026, 11, 10, 23, 0).getTime(), now)).toBe('Yesterday');
    expect(reviewDayLabel(new Date(2026, 11, 7, 9, 0).getTime(), now)).toBe('Mon, Dec 7');
    const r = (startedAt: number) => ({ id: `${startedAt}`, startedAt, endedAt: startedAt, items: [] });
    expect(groupReviewsByDay([r(now - MIN), r(now - 2 * MIN), r(now - 24 * 60 * MIN)], now).map((g) => [g.day, g.reviews.length])).toEqual([['Today', 2], ['Yesterday', 1]]);
    expect(reviewDurationLabel({ startedAt: 0, endedAt: 12 * MIN })).toBe('12 min');
    expect(reviewDurationLabel({ startedAt: 0, endedAt: 9 * MIN, rebuilt: true })).toBe('about 9 min');
    expect(reviewDurationLabel({ startedAt: 0, endedAt: 20000 })).toBe('under 1 min');
    expect([scoreTone(8, 10), scoreTone(6, 10), scoreTone(3, 10)]).toEqual(['good', 'ok', 'bad']);
  });

  it('counts how often a word was asked this week', () => {
    const now = 30 * 24 * 60 * MIN;
    const w = word('a', [answer(now - 8 * 24 * 60 * MIN), answer(now - 60 * MIN), answer(now - MIN), { at: now - MIN, level: 'Seen' }]);
    expect(timesAskedThisWeek(w, now)).toBe(2);
  });

  it('logs a quiz answer from the store with its quiz type and points while a review runs', async () => {
    useStore.setState({ words: [{ ...word('amour'), contexts: [{ context: 'mon amour', definition: 'love' }] }] });
    beginReviewLog();
    await useStore.getState().recordQuizAnswer('amour', 'meaning', true, 1, false, 'meaning');
    endReviewLog();
    await useStore.getState().recordQuizAnswer('amour', 'meaning', true, 1, false, 'meaning');
    const logs = await loadReviewLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0].items[0]).toMatchObject({ wordId: 'amour', meaning: 'love', type: 'meaning', correct: true });
    expect(typeof logs[0].items[0].points).toBe('number');
  });

  it('fits as many word chips as one row holds, with room for "+n more"', () => {
    // 3 chips of 50 with gaps of 6 take 162; "+n more" needs 6 + 80 more
    expect(chipsThatFit([50, 50, 50, 50], 10, 240, 6, 80)).toBe(2);
    expect(chipsThatFit([50, 50, 50, 50], 10, 260, 6, 80)).toBe(3);
    // All of them fit: no room kept for "+n more"
    expect(chipsThatFit([50, 50, 50], 3, 162, 6, 80)).toBe(3);
    // Even a too-wide first chip shows
    expect(chipsThatFit([400], 5, 300, 6, 80)).toBe(1);
    // "+n more" grows with its digits: one more chip fits when only a few are left out
    const more = (left: number) => (left >= 10 ? 70 : 60);
    expect(chipsThatFit([50, 50, 50, 50], 5, 230, 6, more)).toBe(3);
    expect(chipsThatFit([50, 50, 50, 50], 15, 230, 6, more)).toBe(2);
  });

  it('lets a narrow later chip fill room a wide one would waste', () => {
    // In order only one fits with the wide second; skipping it, three do
    expect(chipsPicked([50, 120, 40, 40], 10, 230, 6, 60)).toEqual([0, 2, 3]);
    // Everything fits: all shown in order
    expect(chipsPicked([50, 50], 2, 120, 6, 60)).toEqual([0, 1]);
    // A too-wide first chip still shows
    expect(chipsPicked([400, 50], 5, 300, 6, 60)).toEqual([0]);
  });
});
