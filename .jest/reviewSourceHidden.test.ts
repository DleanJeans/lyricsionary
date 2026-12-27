import { readFileSync } from 'fs';
import { isReviewStarted } from '../src/utils/reviewStarted';

// LYR-573: All | Songs | Books | Snippets hides on Review once a review has started
describe('isReviewStarted', () => {
  it('is false before a review says anything, unless it was carried on after a reload', () => {
    expect(isReviewStarted(null)).toBe(false);
    expect(isReviewStarted(null, true)).toBe(true);
  });

  it('is false at the language picker and on the done screen', () => {
    expect(isReviewStarted({ label: 'Review', finished: false })).toBe(false);
    expect(isReviewStarted({ label: 'Review done', finished: true })).toBe(false);
  });

  it('is true from building the quizzes through the retries', () => {
    expect(isReviewStarted({ label: 'Review', counting: true, finished: false })).toBe(true);
    expect(isReviewStarted({ label: 'Review 3 of 20', finished: false })).toBe(true);
    expect(isReviewStarted({ label: 'Once more: 1 of 2', finished: false })).toBe(true);
  });

  it('folds the switch away, with and without a song open', () => {
    expect(readFileSync('src/components/ReviewHeader.tsx', 'utf8')).toContain('<Collapse open={!started}');
    const learn = readFileSync('src/screens/LearnScreen.tsx', 'utf8');
    expect(learn).toContain('<Collapse open={!reviewStarted} style={styles.headerSource}>');
    expect(learn).toContain('started={reviewStarted}');
  });
});
