/** How far below its resting height the sheet is dragged before letting go closes it */
export const CLOSE_DRAG = 40;
/** A quick swipe, in px a second, goes all the way in its direction whatever the distance */
export const FLING = 900;

/** How much of the sheet shows: what it was dragged to, though never more than its content needs */
export const visibleHeight = (height: number, natural: number) => {
  'worklet';
  return Math.min(height, natural);
};

/** The height under the finger: follows it 1:1, up to the sheet's biggest */
export const draggedHeight = (start: number, dy: number, biggest: number) => {
  'worklet';
  return Math.max(0, Math.min(biggest, start - dy));
};

/**
 * Where the sheet goes when the finger lets go: it stays at the height it was dragged to, a swipe takes it to
 * its biggest or its resting height, and dragged (or swiped) below resting it closes. Null means close.
 */
export const releasedHeight = ({ start, height, velocityY, resting, biggest, natural, canClose }: {
  /** What showed when the drag began, and what it was dragged to */
  start: number;
  height: number;
  /** Down is positive */
  velocityY: number;
  resting: number;
  biggest: number;
  /** What the content needs; a short card rests lower than `resting` */
  natural: number;
  canClose: boolean;
}): number | null => {
  'worklet';
  const rests = Math.min(resting, natural);
  if (velocityY < -FLING) return biggest;
  if (canClose && height < rests - CLOSE_DRAG) return null;
  // From resting, a swipe down closes; from bigger, it goes back to resting
  if (velocityY > FLING) return canClose && start <= rests + 1 ? null : resting;
  return Math.max(resting, height);
};

/** How much of a sheet's room the keyboard covers, from the room's bottom edge and the keyboard's top one */
export const keyboardCover = (roomBottom: number, keyboardTop: number): number => Math.max(0, roomBottom - keyboardTop);

/**
 * How much of the sheet shows while the keyboard covers `cover` of its room (LYR-537). It goes from its own height,
 * `rest`, to `above` sitting on the keyboard, in step with the keyboard: `fullCover` is what that covers once open
 */
export function keyboardVisible(rest: number, above: number, cover: number, fullCover: number, most: number): number {
  'worklet';
  if (cover <= 0) return rest;
  if (fullCover <= 0 || cover >= fullCover) return Math.min(most, cover + above);
  return rest + (cover / fullCover) * (Math.min(most, fullCover + above) - rest);
}
