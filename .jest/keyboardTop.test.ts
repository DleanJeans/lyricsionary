import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKeyboardTracker, GUESSED_COVER, SETTLED_MS } from '../src/utils/keyboardTop';

// DJ's phone, in dp: the keyboard is 310 tall with the system navbar under it
const BOTTOM = 850;
const HEIGHT = 310;
const TOP = BOTTOM - HEIGHT;
const SLIDE = [40, 120, 210, 280, HEIGHT];

describe("the keyboard's top edge (LYR-416)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const track = (canComeEarly = true) => {
    const tops: (number | null)[] = [];
    const tracker = createKeyboardTracker({ bottom: () => BOTTOM, onTop: (top) => tops.push(top), canComeEarly });
    const slide = (heights: number[]) =>
      heights.forEach((height) => {
        tracker.height(height);
        vi.advanceTimersByTime(16);
      });
    return { tracker, tops, slide };
  };

  it('the first time it opens, Android says it is up before it has a height: the real one is taken once it has slid in', () => {
    const { tracker, tops, slide } = track();
    // No height, less the navbar's 24, and the top at the bottom of the screen
    tracker.shown({ screenY: BOTTOM - 24, height: -24 });
    expect(tops).toEqual([BOTTOM * (1 - GUESSED_COVER)]);
    slide(SLIDE);
    vi.advanceTimersByTime(SETTLED_MS);
    expect(tops.at(-1)).toBe(TOP);
    expect(tops).toHaveLength(2);
  });

  it('later openings come with the height', () => {
    const { tracker, tops, slide } = track();
    tracker.shown({ screenY: TOP, height: HEIGHT - 24 });
    expect(tops).toEqual([TOP]);
    slide(SLIDE);
    vi.advanceTimersByTime(SETTLED_MS);
    expect(new Set(tops)).toEqual(new Set([TOP]));
  });

  it('finds the keyboard even when no event comes at all', () => {
    const { tops, slide } = track();
    slide(SLIDE);
    vi.advanceTimersByTime(SETTLED_MS);
    expect(tops).toEqual([TOP]);
  });

  it('follows a keyboard that changes height while it is up', () => {
    const { tracker, tops, slide } = track();
    tracker.shown({ screenY: TOP, height: HEIGHT });
    slide([...SLIDE, HEIGHT - 45]);
    vi.advanceTimersByTime(SETTLED_MS);
    expect(tops.at(-1)).toBe(TOP + 45);
  });

  it('hidden, nothing lifts again while it slides out, however slowly', () => {
    const { tracker, tops, slide } = track();
    tracker.shown({ screenY: TOP, height: HEIGHT });
    slide(SLIDE);
    tracker.hidden();
    for (const height of [250, 120, 30, 0]) {
      tracker.height(height);
      vi.advanceTimersByTime(SETTLED_MS * 2);
    }
    expect(tops.at(-1)).toBeNull();
    expect(tops.filter((top) => top === null)).toHaveLength(1);
    // And the next opening is followed again
    slide(SLIDE);
    vi.advanceTimersByTime(SETTLED_MS);
    expect(tops.at(-1)).toBe(TOP);
  });

  it('elsewhere a keyboard with no height covers nothing (an iPhone with a hardware one)', () => {
    const { tracker, tops } = track(false);
    tracker.shown({ screenY: BOTTOM, height: 0 });
    expect(tops).toEqual([BOTTOM]);
  });
});
