/**
 * Startup watchdog (LYR-87): the launch screen stays up until the saved data and fonts are loaded, so a
 * step that never finishes left the app on it for good, with nothing to tell what went wrong. The steps
 * of the start are tracked, and when the app still isn't open after a while the steps still running are
 * reported (the crash screen shows them and hides the launch screen).
 */

/** How long the start may take before it counts as stuck */
export const STARTUP_TIMEOUT_MS = 20_000;

export interface StartupTracker {
  /** Runs one step of the start, kept as running until it settles */
  track<T>(name: string, step: Promise<T> | (() => Promise<T>)): Promise<T>;
  /** The steps still running, oldest first, with how long each has run */
  running(now?: number): { name: string; ms: number }[];
}

export function createStartupTracker(clock: () => number = Date.now): StartupTracker {
  const pending = new Map<number, { name: string; since: number }>();
  let next = 0;
  return {
    async track(name, step) {
      const id = next++;
      pending.set(id, { name, since: clock() });
      try {
        return await (typeof step === 'function' ? step() : step);
      } finally {
        pending.delete(id);
      }
    },
    running(now = clock()) {
      return [...pending.values()].map((p) => ({ name: p.name, ms: now - p.since }));
    },
  };
}

/** The message of a stuck start, naming the steps still running */
export function stuckMessage(running: { name: string; ms: number }[], waitedMs: number): string {
  const secs = (ms: number) => `${Math.round(ms / 1000)} s`;
  const steps = running.length ? running.map((r) => `${r.name} (${secs(r.ms)})`).join(', ') : 'none (fonts or the first screen)';
  return `The app was still loading after ${secs(waitedMs)}. Still running: ${steps}`;
}

/**
 * Calls `onStuck` once when `isOpen` is still false after `timeoutMs`. Returns a cancel function. The
 * check runs again later in case a long synchronous step held the timer back past the moment the app opened.
 */
export function startStartupWatchdog({
  timeoutMs = STARTUP_TIMEOUT_MS,
  isOpen,
  onStuck,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}: {
  timeoutMs?: number;
  isOpen: () => boolean;
  onStuck: () => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: any) => void;
}): () => void {
  let done = false;
  const handle = setTimer(() => {
    if (done || isOpen()) return;
    done = true;
    onStuck();
  }, timeoutMs);
  return () => {
    done = true;
    clearTimer(handle);
  };
}
