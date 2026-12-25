/** Less than this left to scroll is padding or rounding, not something to point at */
const SLACK = 8;

/** Whether a scroll view still has content under its bottom edge */
export function hasMoreBelow(offset: number, viewport: number, content: number): boolean {
  if (!viewport || !content) return false;
  // Shrinking content pulls the offset back without always saying so
  const at = Math.min(offset, Math.max(0, content - viewport));
  return content - viewport - at > SLACK;
}

/** How much of the Speaking quiz must show before the scroll view counts as scrolled to it */
const PEEK = 48;

/** Whether what starts at `top` is still under the scroll view's bottom edge (both in window coordinates) */
export function isStillBelow(top: number, viewportBottom: number): boolean {
  return top > viewportBottom - PEEK;
}
