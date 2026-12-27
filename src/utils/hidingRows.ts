/**
 * How far the rows over a list are slid up after it scrolls from `from` to `to` (LYR-553): they leave with a scroll
 * down and come back with any scroll up, never further gone than the list has scrolled, so its top stays under them
 */
export function hiddenAfter(hidden: number, from: number, to: number, height: number): number {
  'worklet';
  return Math.max(0, Math.min(hidden + to - from, height, to));
}

/** Where the list is, without the bounce past either end */
export function scrolledTo(offset: number, content: number, shown: number): number {
  'worklet';
  return Math.max(0, Math.min(offset, content - shown));
}
