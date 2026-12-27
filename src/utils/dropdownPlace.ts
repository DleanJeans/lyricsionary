/** Where a dropdown opens from what it is attached to (LYR-540): under it, or over it when there is more room there */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Place {
  left: number;
  width: number;
  maxHeight: number;
  /** One of the two: from the top of the screen when it opens down, from the bottom when it opens up */
  top?: number;
  bottom?: number;
}

const GAP = 4;
const EDGE = 8;
const MAX_HEIGHT = 360;
/** Less room than this under the anchor, and more over it, and it opens upward */
const ENOUGH = 260;

export function placeDropdown(
  anchor: Rect,
  screen: { width: number; height: number },
  /** The lowest it may reach: the bottom of the screen, or the top of the keyboard */
  floor: number,
  width: number,
  /** Which edges are lined up */
  align: 'left' | 'right',
): Place {
  const wide = Math.min(width, screen.width - 2 * EDGE);
  const wanted = align === 'left' ? anchor.x : anchor.x + anchor.width - wide;
  const left = Math.max(EDGE, Math.min(wanted, screen.width - wide - EDGE));
  // An anchor under the keyboard counts as at its top edge, so the list sits right above the keyboard
  const top = Math.min(anchor.y, floor);
  const under = Math.min(anchor.y + anchor.height, floor);
  const below = floor - under - GAP - EDGE;
  const above = top - GAP - EDGE;
  const up = below < ENOUGH && above > below;
  const maxHeight = Math.max(0, Math.min(MAX_HEIGHT, up ? above : below));
  return up ? { left, width: wide, maxHeight, bottom: screen.height - top + GAP } : { left, width: wide, maxHeight, top: under + GAP };
}

/** The likely languages first, in the order given and each once, then all the others */
export function languageSections<T extends { name: string }>(languages: T[], likely: (string | undefined)[]): { top: T[]; rest: T[] } {
  const names = [...new Set(likely)];
  const top = names.flatMap((name) => languages.filter((l) => l.name === name));
  return { top, rest: languages.filter((l) => !names.includes(l.name)) };
}
