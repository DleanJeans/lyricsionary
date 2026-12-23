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
): PopoverPlace | null {
  if (word.y + word.height < 0 || word.y > area.height) return null;
  const roomBelow = area.height - (word.y + word.height) - POPOVER_GAP - POPOVER_MARGIN;
  const roomAbove = word.y - POPOVER_GAP - POPOVER_MARGIN;
  const below = roomBelow >= roomAbove;
  const height = Math.max(
    Math.min(POPOVER_MAX_HEIGHT, below ? roomBelow : roomAbove),
    Math.min(POPOVER_MIN_HEIGHT, area.height),
  );
  const top = below ? word.y + word.height + POPOVER_GAP : word.y - POPOVER_GAP - height;
  const width = Math.min(POPOVER_WIDTH, area.width - 2 * POPOVER_MARGIN);
  const middle = word.x + word.width / 2;
  const left = Math.max(POPOVER_MARGIN, Math.min(middle - width / 2, area.width - width - POPOVER_MARGIN));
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
