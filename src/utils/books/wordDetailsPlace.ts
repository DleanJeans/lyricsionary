import type { WordDetailsPlace } from './readSettings';

/**
 * LYR-247: where Word Details opens in the book reader. The setting counts on wide web screens only: phones
 * keep the sheet, and the app on a wide tablet keeps the right panel.
 */
export function wordDetailsPlaceIn(s: { place: WordDetailsPlace; isWide: boolean; isWeb: boolean }): WordDetailsPlace {
  return s.isWide && s.isWeb ? s.place : 'right';
}

export const POPOVER_WIDTH = 420;
export const POPOVER_MAX_HEIGHT = 600;
export const POPOVER_MIN_HEIGHT = 240;
/** LYR-289: the narrowest it can be dragged */
export const POPOVER_MIN_WIDTH = 320;
/** Space between the word and the popover, which the arrow crosses */
export const POPOVER_GAP = 12;
/** Space kept between the popover and the reader's edges */
export const POPOVER_MARGIN = 8;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PopoverPlace {
  left: number;
  top: number;
  height: number;
  width: number;
  /** Under the word (the arrow points up), else above it */
  below: boolean;
  /** The arrow's middle, from the popover's left edge */
  arrowX: number;
}

/** LYR-289: the size the popover was last dragged to; a side never dragged is left to the defaults */
export interface PopoverSize {
  width?: number;
  height?: number;
}

export const isPopoverSize = (value: unknown): value is PopoverSize =>
  !!value && typeof value === 'object' && Object.values(value).every((n) => typeof n === 'number' && Number.isFinite(n));

/** An edge or corner of the popover that can be dragged */
export interface PopoverEdge {
  x?: 'left' | 'right';
  y?: 'top' | 'bottom';
}

/** The edges and corners to drag: all but the edge that points at the word */
export function popoverEdges(below: boolean): PopoverEdge[] {
  const y = below ? 'bottom' : 'top';
  return [{ x: 'left' }, { x: 'right' }, { y }, { x: 'left', y }, { x: 'right', y }];
}

/**
 * LYR-289: the popover's new size and left after dragging an edge by dx, dy from where it was. The opposite edge
 * stays put, and the dragged one stops at the reader's margin or at the smallest size.
 */
export function resizePopover(
  start: PopoverPlace,
  edge: PopoverEdge,
  dx: number,
  dy: number,
  area: {
    width: number;
    height: number;
  },
): { size: PopoverSize; left: number } {
  const size: PopoverSize = {};
  let left = start.left;
  const clamp = (n: number, min: number, max: number) => Math.max(Math.min(min, max), Math.min(max, n));
  if (edge.x) {
    const right = start.left + start.width;
    const room = edge.x === 'right' ? area.width - POPOVER_MARGIN - start.left : right - POPOVER_MARGIN;
    size.width = clamp(start.width + (edge.x === 'right' ? dx : -dx), POPOVER_MIN_WIDTH, room);
    if (edge.x === 'left') left = right - size.width;
  }
  if (edge.y) {
    // The other edge is by the word, so the room is from there to the reader's far margin
    const room = edge.y === 'bottom' ? area.height - POPOVER_MARGIN - start.top : start.top + start.height - POPOVER_MARGIN;
    size.height = clamp(start.height + (edge.y === 'bottom' ? dy : -dy), POPOVER_MIN_HEIGHT, room);
  }
  return { size, left };
}

/**
 * The popover's place in the reader, from the tapped word's box (both in the reader's own coordinates): under the
 * word, or above it when there's more room there, never wider than the reader allows. Null once the word has
 * scrolled out of the reader's view, which closes the popover.
 */
export function popoverPlace(
  word: Box,
  area: {
    width: number;
    height: number;
  },
  size: PopoverSize = {},
  /** Where a drag put its left edge, else it's centred on the word */
  keptLeft?: number,
): PopoverPlace | null {
  if (word.y + word.height < 0 || word.y > area.height) return null;
  const roomBelow = area.height - (word.y + word.height) - POPOVER_GAP - POPOVER_MARGIN;
  const roomAbove = word.y - POPOVER_GAP - POPOVER_MARGIN;
  const below = roomBelow >= roomAbove;
  const height = Math.max(
    Math.min(size.height ?? POPOVER_MAX_HEIGHT, below ? roomBelow : roomAbove),
    Math.min(POPOVER_MIN_HEIGHT, area.height),
  );
  const top = below ? word.y + word.height + POPOVER_GAP : word.y - POPOVER_GAP - height;
  const width = Math.min(size.width ?? POPOVER_WIDTH, area.width - 2 * POPOVER_MARGIN);
  const middle = word.x + word.width / 2;
  const left = Math.max(POPOVER_MARGIN, Math.min(keptLeft ?? middle - width / 2, area.width - width - POPOVER_MARGIN));
  const arrowX = Math.max(20, Math.min(middle - left, width - 20));
  return {
    left,
    top,
    height,
    width,
    below,
    arrowX,
  };
}
