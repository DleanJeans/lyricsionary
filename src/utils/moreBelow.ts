/** Less than this left to scroll is padding or rounding, not something to point at */
const SLACK = 8;

/** Whether a scroll view still has content under its bottom edge */
export function hasMoreBelow(offset: number, viewport: number, content: number): boolean {
  if (!viewport || !content) return false;
  // Shrinking content pulls the offset back without always saying so
  const at = Math.min(offset, Math.max(0, content - viewport));
  return content - viewport - at > SLACK;
}
