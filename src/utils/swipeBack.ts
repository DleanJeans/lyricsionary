/** How far in from the left edge a swipe back can start */
export const SWIPE_BACK_EDGE = 28;
/** How far the finger moves before the swipe counts as one, not a tap or a scroll */
export const SWIPE_BACK_START = 12;

/** Whether a swipe from the edge went far or fast enough, and didn't come back */
export function isSwipeBack(dx: number, velocityX: number): boolean {
  if (velocityX < -200) return false;
  return dx >= 70 || (dx >= 30 && velocityX >= 500);
}

/**
 * What a finger that's down anywhere on the screen is doing (LYR-613): 'take' goes back, 'leave' gives the touch to
 * whatever is under it. A swipe from the left edge always goes back; further in, only where nothing drags sideways
 */
export function swipeBackMove(startX: number, blocked: boolean, dx: number, dy: number): 'take' | 'leave' | 'wait' {
  'worklet';
  if (startX > SWIPE_BACK_EDGE && blocked) return 'leave';
  if (Math.abs(dy) > SWIPE_BACK_START || dx <= -SWIPE_BACK_START) return 'leave';
  return dx >= SWIPE_BACK_START ? 'take' : 'wait';
}

/** How far from a word a drag can start and still be on it */
const WORD_SLACK = 16;

/** Whether a point is on or right by one of the words, so a drag from it selects and one from empty space goes back */
export function isOnWords(rects: readonly ({ x: number; y: number; width: number; height: number } | undefined)[], x: number, y: number): boolean {
  return rects.some((r) => !!r && x >= r.x - WORD_SLACK && x <= r.x + r.width + WORD_SLACK && y >= r.y - WORD_SLACK / 2 && y <= r.y + r.height + WORD_SLACK / 2);
}
