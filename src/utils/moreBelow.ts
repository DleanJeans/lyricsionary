/** Less than this left to scroll is padding or rounding, not something to point at */
const SLACK = 8;

/** A scroll view's position and heights */
export interface ScrollSizes {
  offset: number;
  viewport: number;
  content: number;
}

/** Shrinking content pulls the offset back without always saying so */
const scrolledTo = ({ offset, viewport, content }: ScrollSizes) => Math.min(offset, Math.max(0, content - viewport));

/** Whether a scroll view still has content under its bottom edge */
export function hasMoreBelow(sizes: ScrollSizes): boolean {
  const { viewport, content } = sizes;
  if (!viewport || !content) return false;
  return content - viewport - scrolledTo(sizes) > SLACK;
}

/** An element showing less than this is only its border and padding, so it still counts as off screen */
const PEEK = 16;

/** Whether an element starting at `top` in the content is wholly under the scroll view's bottom edge */
export function isStillBelow(top: number, sizes: ScrollSizes): boolean {
  return !!sizes.viewport && top > scrolledTo(sizes) + sizes.viewport - PEEK;
}

/**
 * Whether to point down: only while an element is wholly off screen, not for the rest of one that already
 * shows in part (LYR-409). With no element's top known, any content left to scroll to counts.
 */
export function pointsBelow(tops: number[], sizes: ScrollSizes): boolean {
  return hasMoreBelow(sizes) && (!tops.length || tops.some((top) => isStillBelow(top, sizes)));
}
