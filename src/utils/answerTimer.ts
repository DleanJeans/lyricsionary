/**
 * The time from a quiz being ready (shown, and a listening quiz's recording played once) to the answer
 * starting: the pick, the first letter typed or the mic tapped (LYR-279). No time when the app went to the
 * background or the quiz was left in between, or when the answer started before the quiz was ready.
 */
export function answerTimer() {
  let readyAt: number | undefined;
  let actedAt: number | undefined;
  let dropped = false;
  return {
    ready(now = Date.now()) {
      readyAt ??= now;
    },
    /** A letter typed or the mic tapped: only the first counts */
    act(now = Date.now()) {
      actedAt ??= now;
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
      if (dropped || readyAt === undefined || actedAt === undefined || actedAt < readyAt) return undefined;
      return Math.round((actedAt - readyAt) / 100) / 10;
    },
  };
}
