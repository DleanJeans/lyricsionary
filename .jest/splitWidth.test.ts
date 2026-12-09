import { clampSplitWidth, fixedSplitWidth } from '../src/utils/splitWidth';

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

describe('fixedSplitWidth', () => {
  it('keeps the dragged width with no 0 flex basis (web turned flex: 0 into a 0% basis that squeezed the panel)', () => {
    const style = fixedSplitWidth(450);
    expect(style).toEqual({ flexGrow: 0, flexShrink: 0, flexBasis: 450, width: 450 });
    expect(style).not.toHaveProperty('flex');
  });
});
