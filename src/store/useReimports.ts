import { create } from 'zustand';

/** The books being reimported now, by id, each 0 to 1, for the bar on their cards (LYR-361) */
export const useReimports = create<{ parts: Record<string, number> }>(() => ({ parts: {} }));

export function setReimportPart(bookId: string, part: number | null): void {
  const parts = { ...useReimports.getState().parts };
  if (part === null) delete parts[bookId];
  else parts[bookId] = part;
  useReimports.setState({ parts });
}

/** A book doesn't open while its text is being rebuilt (LYR-468). Kept in memory only, so closing the app lifts it */
export const isReimporting = (bookId: string): boolean => useReimports.getState().parts[bookId] !== undefined;
