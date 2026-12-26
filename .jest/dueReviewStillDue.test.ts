import { stillDueIn } from '../src/utils/dueReviewSetup';
import type { WordEntry } from '../src/types';

const word = (id: string, extra: Partial<WordEntry> = {}): WordEntry =>
  ({ id, word: id, language: 'french', pronunciation: '', contexts: [{ context: `Je vois ${id}`, definition: 'x' }], lastLookedUp: 0, ...extra });

describe('stillDueIn (LYR-66)', () => {
  const now = Date.UTC(2026, 11, 26);

  it('drops the words answered since the list was made, and gives the saved copy of the rest', () => {
    const list = [word('porte'), word('maison')];
    const saved = [word('porte', { quiz: { correct: 1, wrong: 0, lastAnsweredAt: now - 1000 } }), word('maison', { note: 'new' })];
    const left = stillDueIn(list, saved, now);
    expect(left.map((w) => w.id)).toEqual(['maison']);
    expect(left[0]).toBe(saved[1]);
  });

  it('drops a word removed since', () => {
    expect(stillDueIn([word('porte')], [], now)).toEqual([]);
  });
});
