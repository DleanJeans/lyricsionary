/** Width one book card wants before a second column is worth it */
export const BOOK_CARD_MIN_WIDTH = 360;
export const BOOK_COLUMN_GAP = 12;

/** How many columns of book cards fit (LYR-242): 1 on phones, up to 3 on wide screens */
export function bookColumns(width: number, wide: boolean): number {
  if (!wide || !(width > 0)) return 1;
  const fit = Math.floor((width + BOOK_COLUMN_GAP) / (BOOK_CARD_MIN_WIDTH + BOOK_COLUMN_GAP));
  return Math.max(1, Math.min(3, fit));
}
