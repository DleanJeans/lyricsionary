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

import { reviewBadgeLeft } from '../src/utils/quizBadge';

describe('reviewBadgeLeft', () => {
  it('never falls back to the due total while a review is picking or loading', () => {
    expect(reviewBadgeLeft(null)).toBe(0);
    expect(reviewBadgeLeft({ total: 0, index: 0 })).toBe(0);
    expect(reviewBadgeLeft({ total: 10, index: 1, finished: true })).toBe(0);
  });
  it('counts what is left in the running review', () => {
    expect(reviewBadgeLeft({ total: 10, index: 1 })).toBe(9);
  });
});

import { idleDueBadge } from '../src/utils/quizBadge';

describe('idleDueBadge', () => {
  it('hides the due total until the no-song screen has settled (app start)', () => {
    expect(idleDueBadge(false, 1097)).toBe(0);
    expect(idleDueBadge(true, 1097)).toBe(1097);
  });
});
