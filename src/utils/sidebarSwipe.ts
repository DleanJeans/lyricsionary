/** How far in from the right edge a swipe can open the phone's sidebar. Android's own Back swipe takes the outermost part of it */
export const SIDEBAR_SWIPE_EDGE = 72;
/** How far a swipe goes to open or close it */
export const SIDEBAR_SWIPE_DISTANCE = 40;
/** How far the finger moves sideways before it's a swipe: less than a drag across words needs (8), so it's first */
export const SIDEBAR_SWIPE_START = 6;
/** How far up or down before it's a scroll, the same as for a drag across words */
const SCROLL_START = 12;
/** A thumb swipes in an arc: up to about 50° off sideways still counts, anything steeper is a scroll (LYR-609) */
const SLANT = 0.8;

/**
 * What a finger that went down where the sidebar can be swiped is doing (LYR-609): 'take' moves the sidebar, 'leave'
 * gives the touch to the words, the scrolling or whatever else is under it. A closed sidebar only takes a swipe left,
 * so a drag right across a line's last words still selects them.
 */
export function sidebarSwipe(open: boolean, dx: number, dy: number): 'take' | 'leave' | 'wait' {
  'worklet';
  const across = Math.abs(dx);
  const along = Math.abs(dy);
  if (across >= SIDEBAR_SWIPE_START && across >= along * SLANT) return open || dx < 0 ? 'take' : 'leave';
  return along >= SCROLL_START ? 'leave' : 'wait';
}
