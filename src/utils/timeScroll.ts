/**
 * Lyrics without synced timings (LYR-662) scroll by how far through the song the player is. This is only
 * an estimate: it's never saved and never stands for a line's time.
 */

/** How often the lyrics move along */
export const TIME_SCROLL_TICK_MS = 100;

/** After scrolling by hand the lyrics are left alone this long */
export const HAND_SCROLL_HOLD_MS = 5000;

/** A scroll this far from where the lyrics were put was made by something else, e.g. a mouse wheel */
const OWN_SCROLL_SLACK = 24;

/** How far through the song a moment is, 0 to 1; null when the player doesn't say how long it is */
export function songFraction(progressMs: number, durationMs: number): number | null {
  return durationMs > 0 ? Math.min(1, Math.max(0, progressMs / durationMs)) : null;
}

/** Where the lyrics are scrolled to at that point of the song: the top at the start, the bottom at the end */
export function timeScrollY(fraction: number, contentHeight: number, viewportHeight: number): number {
  return Math.round(fraction * Math.max(0, contentHeight - viewportHeight));
}

/** Whether a reported scroll isn't one of the last places the lyrics were put */
export function isHandScroll(y: number, ownYs: number[]): boolean {
  return ownYs.length > 0 && ownYs.every((own) => Math.abs(own - y) > OWN_SCROLL_SLACK);
}
