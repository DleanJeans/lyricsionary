import type { WordEntry } from '../src/types';
import { extraPool, orderExtraWords, orderDueWords, prioritizeItems, DEFAULT_REVIEW_PRIORITY } from '../src/utils/reviewQuiz';

const HOUR = 60 * 60 * 1000;
const now = new Date(2026, 11, 11, 21).getTime();
const word = (id: string, quiz?: WordEntry['quiz']): WordEntry => ({
  id, word: `mot${id}`, language: 'French', pronunciation: '',
  contexts: [{ context: `le mot${id}`, definition: 'meaning', songId: 's1' }],
  lastLookedUp: 0,
  quiz,
});

describe('Review "+n more words"', () => {
  // Missed 10 minutes ago: Tricky, which used to put it first in the next round
  const justMissed = word('1', { streak: 0, correct: 0, wrong: 1, lastAnsweredAt: now - 10 * 60 * 1000, lastWrongAt: now - 10 * 60 * 1000 });
  const answeredHourAgo = word('2', { streak: 1, correct: 1, wrong: 0, lastAnsweredAt: now - HOUR, lastCorrectAt: now - HOUR });
  const rested = word('3', { streak: 1, correct: 1, wrong: 0, lastAnsweredAt: now - 2 * 24 * HOUR, lastCorrectAt: now - 2 * 24 * HOUR });
  const never = word('4');

  it('asks words not answered in the last few hours before ones just answered', () => {
    const order = orderExtraWords([justMissed, answeredHourAgo, rested, never], [], undefined, now).map((w) => w.id);
    expect(order.slice(0, 2).sort()).toEqual(['3', '4']);
    expect(order.slice(2)).toEqual(['2', '1']);
  });

  it('leaves out every word already asked in this review, not just the last round', () => {
    const asked = new Set(['1', '2']);
    const pool = extraPool([justMissed, answeredHourAgo, rested, never], asked, new Set(['French']), () => false, now);
    expect(pool.map((w) => w.id).sort()).toEqual(['3', '4']);
  });
});

describe('due words already asked today go last', () => {
  // Noon, so 5 hours ago is still today
  const today = new Date(2026, 11, 11, 12).getTime();
  beforeAll(() => vi.useFakeTimers().setSystemTime(today));
  afterAll(() => vi.useRealTimers());
  const day = 24 * HOUR;
  // Missed this morning (and due again 4 hours on): Tricky, which used to put it first every session
  const missedToday = word('1', { streak: 0, correct: 0, wrong: 1, lastAnsweredAt: today - 5 * HOUR, lastWrongAt: today - 5 * HOUR });
  const askedYesterday = word('2', { streak: 1, correct: 1, wrong: 0, lastAnsweredAt: today - 2 * day, lastCorrectAt: today - 2 * day });
  const neverAsked = word('3');

  it('orders words not asked today before ones asked today, even missed ones', () => {
    const ids = orderDueWords([missedToday, askedYesterday, neverAsked]).map((w) => w.id);
    expect(ids[2]).toBe('1');
  });

  it('does the same in the review picker order', () => {
    const ids = prioritizeItems([missedToday, askedYesterday, neverAsked].map((entry) => ({ entry })), DEFAULT_REVIEW_PRIORITY).map((i) => i.entry.id);
    expect(ids[2]).toBe('1');
  });

  it('still puts missed words first among those not asked today', () => {
    const missedYesterday = word('4', { streak: 0, correct: 0, wrong: 1, lastAnsweredAt: today - 2 * day, lastWrongAt: today - 2 * day });
    expect(orderDueWords([askedYesterday, missedYesterday])[0].id).toBe('4');
  });
});

describe('moreRoundSize', () => {
  it('follows a round under 5 instead of always 5', async () => {
    const { moreRoundSize } = await import('../src/utils/reviewQuiz');
    expect(moreRoundSize(3, 0, 3)).toBe(3);
    expect(moreRoundSize(1, 0, 0)).toBe(1);
    expect(moreRoundSize(10, 0, 10)).toBe(10);
    expect(moreRoundSize(0, 0, 0)).toBe(5);
  });
});
