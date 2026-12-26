import { moreWordsLabel } from '../src/utils/reviewQuiz';

describe('Review done "more words" button (LYR-54)', () => {
  it('says 1 more word', () => {
    expect(moreWordsLabel(1)).toBe('1 more word');
    expect(moreWordsLabel(5)).toBe('5 more words');
  });
});
