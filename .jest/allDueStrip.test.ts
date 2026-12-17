import { allDueStripShown } from '../src/utils/allDueStrip';

describe('allDueStripShown (LYR-77)', () => {
  it('shows over the line-by-line quiz, the way out to the language picker', () => {
    expect(allDueStripShown({ reviewRunning: false, lineQuiz: true, allDueCount: 12 })).toBe(true);
  });
  it('shows over a review of just this song', () => {
    expect(allDueStripShown({ reviewScope: 'song', reviewRunning: true, lineQuiz: false, allDueCount: 3 })).toBe(true);
  });
  it('hides over a review of every due word, or with nothing due', () => {
    expect(allDueStripShown({ reviewRunning: true, lineQuiz: false, allDueCount: 30 })).toBe(false);
    expect(allDueStripShown({ reviewRunning: false, lineQuiz: true, allDueCount: 0 })).toBe(false);
    expect(allDueStripShown({ reviewRunning: false, lineQuiz: false, allDueCount: 5 })).toBe(false);
  });
});
