/** Width one book card wants before a second column is worth it */
export const BOOK_CARD_MIN_WIDTH = 360;
export const BOOK_COLUMN_GAP = 12;

/** How many columns of book cards fit (LYR-242): 1 on phones, up to 3 on wide screens */
export function bookColumns(width: number, wide: boolean): number {
  if (!wide || !(width > 0)) return 1;
  const fit = Math.floor((width + BOOK_COLUMN_GAP) / (BOOK_CARD_MIN_WIDTH + BOOK_COLUMN_GAP));
  return Math.max(1, Math.min(3, fit));
}

/** Narrowest cover tile in the Books grid (LYR-243) */
export const GRID_TILE_MIN_WIDTH = 150;
export const GRID_GAP = 14;

/** How many columns of covers fit in the Books grid (LYR-243): at least 2 (phones), then as many as fit */
export function gridColumns(width: number): number {
  if (!(width > 0)) return 2;
  return Math.max(2, Math.floor((width + GRID_GAP) / (GRID_TILE_MIN_WIDTH + GRID_GAP)));
}

/** Width of one cover tile when `columns` of them share `width` */
export function gridTileWidth(width: number, columns: number): number {
  if (!(width > 0) || columns < 1) return GRID_TILE_MIN_WIDTH;
  return Math.floor((width - GRID_GAP * (columns - 1)) / columns);
}
