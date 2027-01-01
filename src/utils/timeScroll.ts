/**
 * Lyrics without synced timings (LYR-662) scroll by how far through the song the player is. This is only
 * an estimate: it's never saved and never stands for a line's time.
 */

/** Further from the song than this is a seek, or the way back after a scroll by hand */
const FAR_PX = 120;

/** How quickly a far gap is closed, and a small one */
const FAR_EASE_MS = 300;
const NEAR_EASE_MS = 2500;

/** After scrolling by hand the lyrics are left alone this long */
export const HAND_SCROLL_HOLD_MS = 5000;

/** A scroll this far from where the lyrics were put was made by something else, e.g. a mouse wheel */
const OWN_SCROLL_SLACK = 24;

/**
 * Where singing is taken to start until it's set, in seconds. Top-10 intros averaged about 5 s by 2015
 * (Léveillé Gauvin, 2017) and over 20 s in the mid-80s; 12 s sits between them.
 */
export const DEFAULT_SINGING_START = 12;

/** The slider's end; a later start set from the player stretches it */
export const SINGING_START_MAX = 90;

/**
 * How far through the singing a moment is, 0 to 1: 0 during the intro. Null when the player doesn't say
 * how long the song is.
 */
export function songFraction(progressMs: number, durationMs: number, startSec = 0): number | null {
  const startMs = startSec * 1000;
  if (durationMs <= 0) return null;
  if (durationMs <= startMs) return 0;
  return Math.min(1, Math.max(0, (progressMs - startMs) / (durationMs - startMs)));
}

/** Where the lyrics are scrolled to at that point of the song: the top at the start, the bottom at the end */
export function timeScrollY(fraction: number, contentHeight: number, viewportHeight: number): number {
  return Math.round(fraction * Math.max(0, contentHeight - viewportHeight));
}

/**
 * Where the lyrics go next, one frame on. They move at the song's own speed, and a small gap to the
 * player's reading (which wobbles by a few hundred ms) only speeds them up or slows them a little: put
 * straight at each reading, they jittered back and forth.
 */
export function glideY(y: number, target: number, speedPxPerMs: number, frameMs: number): number {
  const gap = target - y;
  if (Math.abs(gap) > FAR_PX) return y + gap * Math.min(1, frameMs / FAR_EASE_MS);
  return y + Math.max(0, speedPxPerMs + gap / NEAR_EASE_MS) * frameMs;
}

/** Whether a reported scroll isn't one of the last places the lyrics were put */
export function isHandScroll(y: number, ownYs: number[]): boolean {
  return ownYs.length > 0 && ownYs.every((own) => Math.abs(own - y) > OWN_SCROLL_SLACK);
}

/** 0:07, 1:32 */
export function formatSongTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
