import { coverBox, HEADER_PILL, PILL_HEIGHT } from '../src/utils/books/readerHeader';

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

describe('Read header pills on a narrow phone (LYR-252)', () => {
  it('fit beside the mini-cover on a 360 wide screen, with a version quick pill', () => {
    // 360 screen less the 16 padding each side, the mini-cover and the two gaps around the spacer
    const room = 360 - 32 - coverBox(1).width - 2 * 10;
    const quickPill = 64;
    // Listen, versions, search, pick words, settings and hide menus
    const narrowest = 6 * HEADER_PILL.minWidth + quickPill + 6 * 6;
    expect(HEADER_PILL.flexShrink).toBe(1);
    expect(narrowest).toBeLessThanOrEqual(room);
  });
});
