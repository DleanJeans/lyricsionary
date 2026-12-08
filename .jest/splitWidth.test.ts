import { clampSplitWidth } from '../src/utils/splitWidth';

describe('clampSplitWidth', () => {
  it('gives 0 for nothing dragged', () => {
    expect(clampSplitWidth(undefined, 1400)).toBe(0);
    expect(clampSplitWidth(-5, 1400)).toBe(0);
  });
  it('keeps both panels usable', () => {
    expect(clampSplitWidth(100, 1400)).toBe(300);
    expect(clampSplitWidth(1300, 1400)).toBe(1040);
    expect(clampSplitWidth(500.4, 1400)).toBe(500);
  });
});
