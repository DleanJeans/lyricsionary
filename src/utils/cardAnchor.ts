/** Keeping a context card where it was on screen across a lookup of one of its words (LYR-259) */

export interface CardAnchor {
  context: string;
  songId?: string;
  bookId?: string;
  occurrence?: number;
  /** The card's top, measured down from the top of the visible details */
  offset: number;
}

/** Room left over the looked-up line's card, for the "Contexts" label */
export const START_OFFSET = 36;
/** A card this far down the screen at most (part of its height) is in view already, so the page isn't scrolled to it */
const NEAR_TOP = 0.3;

export function isNearTop(cardY: number, viewportHeight: number): boolean {
  return cardY <= viewportHeight * NEAR_TOP;
}

interface AnchorableBlock {
  uid: number;
  context: string;
  songId?: string;
  bookId?: string;
  occurrence?: number;
}

/** The card of the anchor's line: the one about the same word of it when the line has several cards */
export function findAnchorBlock<T extends AnchorableBlock>(blocks: T[], anchor: CardAnchor): T | undefined {
  const sameLine = blocks.filter(
    (b) => b.context.trim() === anchor.context.trim() && b.songId === anchor.songId && b.bookId === anchor.bookId
  );
  return sameLine.find((b) => (b.occurrence || 1) === (anchor.occurrence || 1)) ?? sameLine[0];
}

/**
 * LYR-564: where to scroll so a card being edited stays put after what's above it grew by `growth` (shrank when
 * negative). Shrinking by more than was scrolled gets blank room on top instead.
 */
export function keptScroll(scrollY: number, spacer: number, growth: number, viewportHeight: number) {
  const raw = Math.round(scrollY - spacer + growth);
  const next = Math.max(0, raw);
  return { spacer: Math.max(0, -raw), scrollY: next, minHeight: next + viewportHeight };
}

/**
 * Where to scroll so a card at `cardY` in the details sits `offset` below the top of the screen again.
 * A page with less above the card than that gets blank room on top (`spacer`), and a short one is made
 * tall enough to scroll that far (`minHeight`).
 */
export function anchorScroll(cardY: number, offset: number, viewportHeight: number) {
  const spacer = Math.max(0, Math.round(offset - cardY));
  const scrollY = Math.max(0, Math.round(cardY + spacer - offset));
  return { spacer, scrollY, minHeight: scrollY + viewportHeight };
}
