export const SPLIT_MIN_RIGHT = 300;
export const SPLIT_MIN_LEFT = 360;

/** Width of the right panel of a split, kept so both panels stay usable; 0 (or nothing) when no width was dragged yet */
export function clampSplitWidth(value: unknown, total: number): number {
  if (typeof value !== 'number' || !isFinite(value) || value <= 0) return 0;
  const max = Math.max(SPLIT_MIN_RIGHT, total - SPLIT_MIN_LEFT);
  return Math.round(Math.min(max, Math.max(SPLIT_MIN_RIGHT, value)));
}
