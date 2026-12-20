/**
 * LYR-178: a word and its IPA that don't fit roll to the end and back instead of being cut with "…".
 * Timing, and the stagger that keeps a list of long words from moving in step.
 */
export const ROLL = {
  /** Wait after the row shows before the first move */
  waitMs: 1500,
  /** Rest at each end */
  restMs: 1500,
  /** Pixels a second while moving */
  speed: 40,
  /** Shortest move, so a few hidden pixels don't jump */
  minGlideMs: 900,
  /** Rows that show together start this far apart... */
  staggerMs: 400,
  /** ...in a cycle of this many, so the tenth row doesn't wait four seconds */
  staggerCycle: 5,
  /** Rounds (to the end and back) when the row shows; then it rests at the start */
  rounds: 2,
  /** Width of the fade on a side with hidden text */
  fadeWidth: 18,
} as const;

/** How far the text has to move to show its end, or 0 when it fits (a pixel's rounding doesn't count) */
export function rollOverflow(room: number, content: number): number {
  const over = content - room;
  return room > 0 && over > 1 ? Math.ceil(over) : 0;
}

/** How long one move to the end (or back) takes */
export function rollGlideMs(over: number): number {
  return Math.max(ROLL.minGlideMs, Math.round((over / ROLL.speed) * 1000));
}

/** One round: to the end, rest, back, rest */
export function rollRoundMs(over: number): number {
  return 2 * rollGlideMs(over) + 2 * ROLL.restMs;
}

let windowStart = -Infinity;
let startsInWindow = 0;

/**
 * Wait before a newly shown row starts rolling: rows shown within a second of each other (a list drawing)
 * start ROLL.staggerMs apart, in cycles of ROLL.staggerCycle
 */
export function nextRollDelay(now: number): number {
  if (now - windowStart > 1000) {
    windowStart = now;
    startsInWindow = 0;
  }
  const slot = startsInWindow++ % ROLL.staggerCycle;
  return ROLL.waitMs + slot * ROLL.staggerMs;
}

/** Tests only */
export function resetRollStagger() {
  windowStart = -Infinity;
  startsInWindow = 0;
}

/** Fades show on the side that still has hidden text: left once moved off the start, right until the end */
export function rollFades(position: number, over: number): { left: boolean; right: boolean } {
  return { left: over > 0 && position > 1, right: over > 0 && position < over - 1 };
}
