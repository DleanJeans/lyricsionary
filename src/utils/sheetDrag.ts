/**
 * The maths of a sheet that is pulled up as its content is scrolled up (LYR-258): a swipe first grows the
 * sheet, and what is left of it past the sheet's tallest size scrolls the content; a swipe down at the top of
 * the content shrinks it again.
 */

/** The sheet's height and its content's scroll position after dragging dy (negative is up) from `start` */
export function dragSheet(start: number, dy: number, rest: number, limit: number): { height: number; scroll: number } {
  const wanted = start - dy;
  const top = Math.max(rest, limit);
  return { height: Math.min(top, Math.max(rest, wanted)), scroll: Math.max(0, wanted - top) };
}

/** Whether a drag let go at `height` with velocity vy (negative is up) settles pulled up, else resting */
export function settlesUp(height: number, vy: number, rest: number, limit: number): boolean {
  if (vy < -0.3) return true;
  if (vy > 0.3) return false;
  return height > (rest + Math.max(rest, limit)) / 2;
}

/** Whether a finger moving over the content moves the sheet rather than scrolls it */
export function takesDrag(g: { dx: number; dy: number }, expanded: boolean, scrollY: number): boolean {
  if (Math.abs(g.dy) <= 6 || Math.abs(g.dy) <= Math.abs(g.dx)) return false;
  return !expanded || (g.dy > 0 && scrollY <= 0);
}
