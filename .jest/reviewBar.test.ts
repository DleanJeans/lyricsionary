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
