/** Least time between two update checks made on coming back to the app */
export const RESUME_CHECK_GAP_MS = 60_000;

/** An update is looked for when the app comes back to the front, the setting is on, and the last check wasn't just now */
export function shouldCheckOnResume(opts: { enabled: boolean; lastCheckAt: number; now: number; gapMs?: number }): boolean {
  return opts.enabled && opts.now - opts.lastCheckAt >= (opts.gapMs ?? RESUME_CHECK_GAP_MS);
}

/**
 * The app restarts into a found update only when nothing would be lost: not in a running review (its
 * restart would start a fresh one) and not while a text box is being typed in. Otherwise the update only
 * downloads and is used the next time the app starts.
 */
export function canReloadNow(state: { reviewRunning: boolean; typing: boolean }): boolean {
  return !state.reviewRunning && !state.typing;
}
