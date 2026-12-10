import { quizBadgeText } from '../src/utils/quizBadge';

describe('quizBadgeText', () => {
  it('shows position/total during a review', () => {
    expect(quizBadgeText(1, 10)).toBe('1/10');
  });
  it('shows only the count outside a review', () => {
    expect(quizBadgeText(9)).toBe('9');
    expect(quizBadgeText(9, 0)).toBe('9');
  });
});

import { reviewBadgePosition } from '../src/utils/quizBadge';

describe('reviewBadgePosition', () => {
  it('never falls back to the due total while a review is picking or loading', () => {
    expect(reviewBadgePosition(null)).toBe(0);
    expect(reviewBadgePosition({ total: 0, index: 0 })).toBe(0);
    expect(reviewBadgePosition({ total: 10, index: 1, finished: true })).toBe(0);
  });
  it('shows the position in the running review', () => {
    expect(reviewBadgePosition({ total: 10, index: 0 })).toBe(1);
    expect(reviewBadgePosition({ total: 10, index: 3 })).toBe(4);
    expect(reviewBadgePosition({ total: 10, index: 12 })).toBe(10);
  });
});

import { idleDueBadge } from '../src/utils/quizBadge';

describe('idleDueBadge', () => {
  it('hides the due total until the no-song screen has settled (app start)', () => {
    expect(idleDueBadge(false, 1097)).toBe(0);
    expect(idleDueBadge(true, 1097)).toBe(1097);
  });
});
