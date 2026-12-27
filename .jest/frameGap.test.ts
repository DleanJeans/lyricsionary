import { gapBetween, gapToNext, nextFrame, type FrameBox } from '../src/utils/frameGap';

// LYR-498: the frames of dragged words reach the next word however far justifying puts it, and stop at the line's end
const box = (token: number, rect?: [number, number, number, number], part = 0): FrameBox => ({
  token,
  part,
  node: { current: rect ? { measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) => done(...rect) } : null },
});

describe('the room between framed words', () => {
  it('is the space from one word box to the next, in either direction', () => {
    const word = { x: 100, y: 50, width: 40, height: 24 };
    expect(gapBetween(word, { x: 170, y: 50, width: 20, height: 24 }, false)).toBe(30);
    expect(gapBetween(word, { x: 40, y: 50, width: 20, height: 24 }, true)).toBe(40);
  });

  it('is nothing when the next word starts another row', () => {
    expect(gapBetween({ x: 300, y: 50, width: 40, height: 24 }, { x: 16, y: 88, width: 40, height: 24 }, false)).toBe(0);
  });

  it('is measured to the next frame of the line, an elided word piece by piece', () => {
    const first = box(2, [0, 0, 30, 24]);
    const piece = box(4, [50, 0, 10, 24]);
    const rest = box(4, [60, 0, 40, 24], 1);
    const all = [rest, first, piece];
    expect(nextFrame(all, first)).toBe(piece);
    expect(nextFrame(all, piece)).toBe(rest);
    expect(nextFrame(all, rest)).toBeUndefined();
    const gaps: number[] = [];
    for (const from of all) gapToNext(all, from, false, (gap) => gaps.push(gap));
    expect(gaps).toEqual([20, 0]);
  });

  it('waits when a word has no view to measure', () => {
    const gaps: number[] = [];
    gapToNext([box(1), box(2, [50, 0, 10, 24])], box(1), false, (gap) => gaps.push(gap));
    expect(gaps).toEqual([]);
  });
});
