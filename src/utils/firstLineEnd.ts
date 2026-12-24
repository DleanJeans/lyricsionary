export interface BoxRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Where the first visual line of a wrapped lyric line ends, from the boxes of its words (in drawing order).
 * Words on one line share their bottom (the line aligns them with flex-end), so the first line is every box
 * whose bottom is the first box's. Right to left, the line ends at its leftmost box.
 */
export function firstLineEnd(boxes: BoxRect[], rtl = false): { x: number; bottom: number } | null {
  const drawn = boxes.filter((box) => box.right - box.left > 0 && box.bottom - box.top > 0);
  if (!drawn.length) return null;
  const bottom = drawn[0].bottom;
  const first = drawn.filter((box) => Math.abs(box.bottom - bottom) < 4);
  return {
    x: rtl ? Math.min(...first.map((box) => box.left)) : Math.max(...first.map((box) => box.right)),
    bottom,
  };
}

/** Left edge of a toolbar placed just after where a line ends, kept inside the window */
export function toolbarLeft(end: number, toolbarWidth: number, windowWidth: number, rtl = false, gap = 4): number {
  const left = rtl ? end - gap - toolbarWidth : end + gap;
  return Math.max(0, Math.min(left, windowWidth - toolbarWidth));
}
