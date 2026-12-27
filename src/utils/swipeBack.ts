/** How far in from the left edge a swipe back can start */
export const SWIPE_BACK_EDGE = 28;
/** How far the finger moves before the swipe counts as one, not a tap or a scroll */
export const SWIPE_BACK_START = 12;

/** Whether a swipe from the edge went far or fast enough, and didn't come back */
export function isSwipeBack(dx: number, velocityX: number): boolean {
  if (velocityX < -200) return false;
  return dx >= 70 || (dx >= 30 && velocityX >= 500);
}
