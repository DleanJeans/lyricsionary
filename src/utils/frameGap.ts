import type { RefObject } from 'react';

/**
 * Where the frames of the words dragged over stand (LYR-498), so a side open towards the next word reaches just
 * that far. Justified text stretches the spaces, and a meaning wider than its word holds its neighbors off.
 */

type Measurable = { measureInWindow?: (done: (x: number, y: number, width: number, height: number) => void) => void };

export interface FrameBox {
  token: number;
  /** Which piece of an elided word */
  part: number;
  /** The view over the word's own text */
  node: RefObject<unknown>;
}

const comesAfter = (a: FrameBox, b: FrameBox) => a.token > b.token || (a.token === b.token && a.part > b.part);

/** The frame that follows `from` in its line */
export function nextFrame(boxes: Iterable<FrameBox>, from: FrameBox): FrameBox | undefined {
  let next: FrameBox | undefined;
  for (const box of boxes) if (comesAfter(box, from) && (!next || comesAfter(next, box))) next = box;
  return next;
}

type Rect = { x: number; y: number; width: number; height: number };

/** The room between a word and the next; 0 when the next one starts another row, so nothing reaches past the line's end */
export function gapBetween(from: Rect, next: Rect, rtl: boolean): number {
  if (Math.abs(next.y + next.height - from.y - from.height) > from.height / 2) return 0;
  return Math.max(0, rtl ? from.x - next.x - next.width : next.x - from.x - from.width);
}

/** Measures the room from `from` to the next frame and passes it to `done`; not called when either can't be measured */
export function gapToNext(boxes: Iterable<FrameBox>, from: FrameBox, rtl: boolean, done: (gap: number) => void): void {
  const next = nextFrame(boxes, from);
  const mine = from.node.current as Measurable | null;
  const theirs = next?.node.current as Measurable | null | undefined;
  if (!mine?.measureInWindow || !theirs?.measureInWindow) return;
  mine.measureInWindow((x, y, width, height) => {
    theirs.measureInWindow!((nx, ny, nw, nh) => done(gapBetween({ x, y, width, height }, { x: nx, y: ny, width: nw, height: nh }, rtl)));
  });
}
