import { LINEAR_SLIDER_MAX, sliderPositionOf, sliderValueAt } from '../src/utils/sliderScale';

describe('sliderScale', () => {
  it('is linear for small totals', () => {
    expect(sliderValueAt(0, 20)).toBe(1);
    expect(sliderValueAt(1, 20)).toBe(20);
    expect(sliderValueAt(0.5, 5)).toBe(3);
    expect(sliderPositionOf(5, 5)).toBe(1);
    expect(sliderPositionOf(3, 5)).toBeCloseTo(0.5);
    expect(sliderValueAt(0.5, LINEAR_SLIDER_MAX)).toBe(26);
  });
  it('is logarithmic above the cut-off', () => {
    expect(sliderValueAt(0.5, 400)).toBe(20);
    expect(sliderPositionOf(20, 400)).toBeCloseTo(0.5);
    expect(sliderValueAt(1, 400)).toBe(400);
  });
  it('round-trips and handles max 1', () => {
    for (const max of [2, 7, 50, 51, 300]) for (const v of [1, 2, max]) if (v <= max) expect(sliderValueAt(sliderPositionOf(v, max), max)).toBe(v);
    expect(sliderValueAt(0.7, 1)).toBe(1);
    expect(sliderPositionOf(1, 1)).toBe(0);
  });
});
