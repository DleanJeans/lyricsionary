/** Where a tab's content slides from and to, in px, when the open tab goes from `from` to `to` (LYR-544) */
export function tabSlideRange(from: number, to: number, pane: number, width: number): [number, number] {
  const side = Math.sign(to - from) * width;
  // The new one comes in from the side its tab is on; the one left goes out the other way
  if (pane === to) return [side, 0];
  if (pane === from) return [0, -side];
  return [0, 0];
}
