import type { WordEntry } from '../src/types';
import { extraPool, orderExtraWords } from '../src/utils/reviewQuiz';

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
