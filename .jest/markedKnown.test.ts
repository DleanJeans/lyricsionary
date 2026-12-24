import { carryFromLevel, isMarkedKnown, isRefreshDue, nextAskableAt } from '../src/utils/skills';
import { isDue } from '../src/utils/wordQuiz';
import type { WordEntry } from '../src/types';

const word = (changes: Partial<WordEntry> = {}): WordEntry => ({
  id: 'a', word: 'demandaient', language: 'French', pronunciation: '/də.mɑ̃.dɛ/', lastLookedUp: 0,
  contexts: [{ context: 'les gens me demandaient', definition: 'asked' }],
  masteryLevel: 'Known', skillCarry: carryFromLevel('Known'), refresh: { step: 0, next: 0 },
  history: [{ at: 0, level: 'Known', saved: true }], ...changes,
});

describe('words set to 100% by hand (LYR-310)', () => {
  it('are marked known and never come up for review, keeping their meaning and line', () => {
    expect(isMarkedKnown(word())).toBe(true);
    expect(isRefreshDue(word(), 1000)).toBe(false);
    expect(isDue(word(), 1000)).toBe(false);
    expect(nextAskableAt(word(), 1000)).toBeNull();
  });

  it('are not once quizzed, however long ago', () => {
    const answered = [
      word({ history: [{ at: 1, kind: 'meaning', correct: true }] }),
      word({ quiz: { streak: 0, correct: 1, wrong: 0 } }),
      word({ quizTypes: { meaning: { correct: true, at: 1 } } }),
    ];
    for (const w of answered) {
      expect(isMarkedKnown(w)).toBe(false);
      expect(isRefreshDue(w, 1000)).toBe(true);
    }
  });

  it('are only the ones at 100%', () => {
    expect(isMarkedKnown(word({ skillCarry: carryFromLevel('Recalled') }))).toBe(false);
  });
});

it('covers a base form saved automatically, with no line of its own', () => {
  const base = word({ word: 'demander', contexts: [{ context: '', definition: 'to ask' }], history: [{ at: 0, level: 'Known', saved: true }], refresh: { step: 0, next: 0 } });
  expect(isMarkedKnown(base)).toBe(true);
  expect(isDue(base, 1000)).toBe(false);
});
