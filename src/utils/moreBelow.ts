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

/** Where the cards being followed sit in the content (LYR-412) */
export interface CardsPlace {
  top: number;
  height: number;
}

/** Whether the followed cards show down to their bottom edge */
export function showsWhole({ top, height }: CardsPlace, sizes: ScrollSizes): boolean {
  return top + height <= scrolledTo(sizes) + sizes.viewport + SLACK;
}

/** Whether the scroll view is at the bottom, with something above to have scrolled past */
export function isAtEnd(sizes: ScrollSizes): boolean {
  return sizes.content > sizes.viewport && sizes.offset > 0 && !hasMoreBelow(sizes);
}

/**
 * Where to scroll once the followed cards changed size (LYR-412): back to the bottom when that's where it was,
 * else just far enough to show them down to their bottom edge. Never so far that their top goes off screen,
 * and never back up. null when nothing has to move.
 */
export function followTo(
  { top, height }: CardsPlace,
  atEnd: boolean,
  sizes: ScrollSizes,
  /** Where the end is and what shows the cards' bottom, when the skills panel changes them as it slides (LYR-621) */
  { end, showing }: { end: number; showing: number } = { end: Math.max(0, sizes.content - sizes.viewport), showing: top + height - sizes.viewport },
): number | null {
  const from = scrolledTo(sizes);
  const to = Math.min(end, atEnd ? end : showing, Math.max(0, top - SLACK));
  return to > from + 1 ? to : null;
}

/** Whether the followed cards are on screen, in part at least */
export function cardsOnScreen({ top }: CardsPlace, sizes: ScrollSizes): boolean {
  return !isStillBelow(top, sizes);
}

/**
 * Whether to point down: only while an element is wholly off screen, not for the rest of one that already
 * shows in part (LYR-409). With no element's top known, any content left to scroll to counts.
 */
export function pointsBelow(tops: number[], sizes: ScrollSizes): boolean {
  return hasMoreBelow(sizes) && (!tops.length || tops.some((top) => isStillBelow(top, sizes)));
}

/** A finger this far up is a swipe, not a tap or a wobble */
export const SWIPE_UP = 24;

/**
 * Whether a swipe up asks for the skills panel back (LYR-575): the panel is down for the cards and there was
 * nothing left to scroll when the finger went down, so the swipe can't have been meant as a scroll. It pulls the
 * panel up with the finger, and it then stays until the cards are tapped.
 */
export function asksPanelBack(panelAway: boolean, sizes: ScrollSizes): boolean {
  return panelAway && !hasMoreBelow(sizes);
}

/** Where something stands down the window */
export interface Span {
  y: number;
  height: number;
}

/** The part of the window a scroll shows, without what lies over its bottom */
export interface ShownArea {
  top: number;
  bottom: number;
}

/** How much of the view a card taller than it has to fill to count as in view */
const FILLS = 0.9;

/**
 * Whether a card is fully scrolled into view, with the part of it that's about to animate (LYR-630). A card taller
 * than the view can't be, so it has to fill nearly all of it instead.
 */
export function fullyInView(card: Span, part: Span, { top, bottom }: ShownArea): boolean {
  const room = bottom - top;
  const shows = Math.min(card.y + card.height, bottom) - Math.max(card.y, top);
  const whole = part.y >= top - SLACK && part.y + part.height <= bottom + SLACK;
  return whole && shows >= (card.height <= room + SLACK ? card.height : room * FILLS) - SLACK;
}
