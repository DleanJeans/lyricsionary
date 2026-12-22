import { coverBox, PILL_HEIGHT } from '../src/utils/books/readerHeader';

describe('Read header mini-cover (LYR-227)', () => {
  it('is the full cover at 0', () => {
    const b = coverBox(0);
    expect(b.scale).toBe(1);
    expect(b.width).toBe(34);
    expect(b.height).toBe(48);
  });
  it('is as tall as a pill at 1 and keeps the shape', () => {
    const b = coverBox(1);
    expect(b.height).toBeCloseTo(PILL_HEIGHT, 5);
    expect(b.width / b.height).toBeCloseTo(34 / 48, 5);
  });
});
