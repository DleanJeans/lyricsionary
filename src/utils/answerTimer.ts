/** How long after a letter is added the clock stays stopped (LYR-406) */
export const WRITING_PAUSE_MS = 1000;

/** What the Quick Bonus bar draws (LYR-406), in seconds */
export interface AnswerClock {
  /** Time used so far, writing left out; it runs on after an answer */
  thought: number;
  /** The time the answer stands at: the last pick, the mic tap or Check */
  answered?: number;
  /** Stopped while letters are being added */
  paused: boolean;
}

/**
 * The time from a quiz being ready (shown, and a listening quiz's recording played once) to the answer:
 * the pick or the mic tap (LYR-279) of the try that
 * counted (LYR-603). A typed answer is timed to Check, leaving out the time spent writing
 * (LYR-406): each letter added stops the clock for a second, deleting doesn't. No time when the app went
 * to the background or the quiz was left in between, or when the answer started before the quiz was ready.
 */
export function answerTimer() {
  let readyAt: number | undefined;
  let actedAt: number | undefined;
  let dropped = false;
  let early = false;
  // Writing: the pauses already over, and the one running or last run
  let pausedMs = 0;
  let pauseFrom: number | undefined;
  let pauseUntil = 0;
  const pausedAt = (t: number) => pausedMs + (pauseFrom === undefined ? 0 : Math.max(0, Math.min(t, pauseUntil) - pauseFrom));
  const secondsAt = (t: number) => Math.max(0, Math.round((t - readyAt! - pausedAt(t)) / 100) / 10);
  return {
    ready(now = Date.now()) {
      readyAt ??= now;
    },
    /** The mic tapped: only the first counts */
    act(now = Date.now()) {
      actedAt ??= now;
    },
    /** The mic stopped without the answer: the clock runs on, as if it was never tapped (LYR-603) */
    miss() {
      actedAt = undefined;
    },
    /** A letter added: the clock stops for a moment */
    wrote(now = Date.now()) {
      if (readyAt === undefined) early = true;
      if (actedAt !== undefined) return;
      if (pauseFrom === undefined || now >= pauseUntil) {
        pausedMs = pausedAt(now);
        pauseFrom = now;
      }
      pauseUntil = now + WRITING_PAUSE_MS;
    },
    /** A typed answer checked; nothing for one that wasn't written */
    end(now = Date.now()) {
      if (pauseFrom !== undefined) actedAt ??= now;
    },
    /** An option picked: the last one picked before Check counts */
    pick(now = Date.now()) {
      actedAt = now;
    },
    /** The quiz left the screen: a problem only once it was ready and not answered yet */
    away() {
      if (readyAt !== undefined && actedAt === undefined) dropped = true;
    },
    /** No time for this one, e.g. a resumed quiz or the app gone to the background before the answer */
    drop() {
      if (actedAt === undefined) dropped = true;
    },
    seconds(): number | undefined {
      if (dropped || early || readyAt === undefined || actedAt === undefined || actedAt < readyAt) return undefined;
      return secondsAt(actedAt);
    },
    /** Undefined when this answer isn't timed */
    clock(now = Date.now()): AnswerClock | undefined {
      if (dropped || early || (actedAt !== undefined && (readyAt === undefined || actedAt < readyAt))) return undefined;
      if (readyAt === undefined) return { thought: 0, paused: false };
      return {
        thought: Math.max(0, (now - readyAt - pausedAt(now)) / 1000),
        ...(actedAt === undefined ? {} : { answered: secondsAt(actedAt) }),
        paused: actedAt === undefined && now < pauseUntil,
      };
    },
  };
}

export type AnswerTimer = ReturnType<typeof answerTimer>;
