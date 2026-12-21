/** Least time between two update checks made on coming back to the app */
export const RESUME_CHECK_GAP_MS = 60_000;

/** An update is looked for when the app comes back to the front and the last check wasn't just now */
export function shouldCheckOnResume(opts: { lastCheckAt: number; now: number; gapMs?: number }): boolean {
  return opts.now - opts.lastCheckAt >= (opts.gapMs ?? RESUME_CHECK_GAP_MS);
}

/**
 * The app restarts into a found update only when nothing would be lost: not in a running review (its
 * restart would start a fresh one) and not while a text box is being typed in. Otherwise the update only
 * downloads and is used the next time the app starts.
 */
export function canReloadNow(state: { reviewRunning: boolean; typing: boolean }): boolean {
  return !state.reviewRunning && !state.typing;
}

/**
 * What happens once an update is downloaded (LYR-191). With "Apply updates on next launch" on (the default),
 * it is never restarted into while the app is open: it waits for the next launch, or a tap on the sidebar's
 * update button. Off, the old auto reload on resume decides, and only when nothing would be lost.
 */
export function afterUpdateDownload(state: {
  applyOnNextLaunch: boolean;
  autoReload: boolean;
  reviewRunning: boolean;
  typing: boolean;
}): 'reload' | 'wait' {
  if (state.applyOnNextLaunch || !state.autoReload) return 'wait';
  return canReloadNow(state) ? 'reload' : 'wait';
}

/**
 * The launch's update check when updates apply on next launch: never blocks the launch or restarts. A found
 * update downloads in the background, and once it's in, the sidebar's update button shows (LYR-191)
 */
export async function downloadUpdateInBackground(deps: {
  check: () => Promise<{ isAvailable: boolean }>;
  fetch: () => Promise<unknown>;
  onReady: () => void;
}): Promise<'downloaded' | 'none' | 'failed'> {
  try {
    if (!(await deps.check()).isAvailable) return 'none';
    await deps.fetch();
    deps.onReady();
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/** Font size that keeps a button's label on one line: the full size when it fits, smaller (down to min) when the button is narrow */
export function fitFontSize(width: number, text: string, max = 13, min = 9): number {
  if (width <= 0) return max;
  return Math.max(min, Math.min(max, Math.floor((width / (text.length * 0.6)) * 10) / 10));
}
