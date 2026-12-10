import { quizBadgeText } from '../src/utils/quizBadge';

describe('quizBadgeText', () => {
  it('shows left/total during a review', () => {
    expect(quizBadgeText(9, 10)).toBe('9/10');
  });
  it('shows only the count outside a review', () => {
    expect(quizBadgeText(9)).toBe('9');
    expect(quizBadgeText(9, 0)).toBe('9');
  });
});
