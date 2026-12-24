import { segmentTone } from '../src/utils/reviewBar';

describe('segmentTone', () => {
  it('is green for right and red for wrong', () => {
    expect(segmentTone(true)).toBe('success');
    expect(segmentTone(false)).toBe('danger');
  });
  it('is yellow for close or hinted right answers', () => {
    expect(segmentTone(true, 'close')).toBe('warning');
    expect(segmentTone(true, 'hinted')).toBe('warning');
  });
  it('keeps the default color before an answer', () => {
    expect(segmentTone(undefined)).toBe('primary');
  });
});

import { showsCancelReview } from '../src/utils/reviewBar';

describe('showsCancelReview', () => {
  it('shows while an inline review is running', () => {
    expect(showsCancelReview(true, true, false)).toBe(true);
  });
  it('hides on the picker, once finished, and in dialogs (which have their own close)', () => {
    expect(showsCancelReview(true, false, false)).toBe(false);
    expect(showsCancelReview(true, true, true)).toBe(false);
    expect(showsCancelReview(false, true, false)).toBe(false);
  });
});

import { cancelReviewLabel } from '../src/utils/reviewBar';

describe('cancelReviewLabel', () => {
  it('names the setup step it returns to', () => {
    expect(cancelReviewLabel(true)).toContain('languages');
    expect(cancelReviewLabel(false)).toContain('how many');
  });
});

import { retryColumns } from '../src/utils/reviewBar';

describe('retryColumns', () => {
  it('puts each retry under its own red bar, in order', () => {
    expect(retryColumns([true, false, true, false], 5, 2)).toEqual([0, 1, 0, 1, 0]);
  });
  it('shares a red bar when a line missed several words', () => {
    expect(retryColumns([false, true], 2, 3)).toEqual([3, 0]);
  });
  it('has no retries without a miss', () => {
    expect(retryColumns([true, true], 2, 0)).toEqual([0, 0]);
  });
});
