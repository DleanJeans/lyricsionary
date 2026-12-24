import { countValue } from '../src/utils/countUp';

describe('countValue', () => {
  it('stays at the start during the delay and ends on the target', () => {
    expect(countValue(50, 75, 0, 300, 750)).toBe(50);
    expect(countValue(50, 75, 700, 300, 750)).toBe(50);
    expect(countValue(50, 75, 1050, 300, 750)).toBe(75);
  });

  it('counts down too, and passes through values in between', () => {
    const mid = countValue(100, 50, 900, 300, 750);
    expect(mid).toBeLessThan(100);
    expect(mid).toBeGreaterThan(50);
  });
});
