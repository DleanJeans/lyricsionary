import { stepChange } from '../src/utils/stepChange';

describe('stepChange', () => {
  it('fills steps one after another on one progress value', () => {
    // 10 -> 60: step 0 fills first, step 1 only starts after step 0 is full
    expect(stepChange(1, 10, 60, 0.3).size).toBe(0); // p=25
    expect(stepChange(0, 10, 60, 0.3).size).toBeCloseTo(0.6);
    expect(stepChange(1, 10, 60, 1).size).toBe(1);
    expect(stepChange(2, 10, 60, 1).size).toBeCloseTo(0.4);
  });
  it('loses from the top step down', () => {
    expect(stepChange(2, 60, 10, 0.2).size).toBeGreaterThan(0);
    expect(stepChange(0, 60, 10, 0.2).size).toBe(0);
  });
});
