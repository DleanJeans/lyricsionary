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

/**
 * Where the last start got to, kept in storage as it goes. A start that froze (a long synchronous step
 * holds back every timer, so the watchdog above never fires) leaves it unfinished, and the next start
 * skips the steps that can be skipped and says where the last one stopped (LYR-87).
 */
export interface StartupProgress {
  step: string;
  at: number;
  done: boolean;
}

export const STARTUP_PROGRESS_KEY = '@lyricsionary_startup_progress';

/** The last start's progress when it never finished, else null */
export function unfinishedStart(raw: string | null | undefined): StartupProgress | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object' || p.done !== false || typeof p.step !== 'string') return null;
    return { step: p.step, at: typeof p.at === 'number' ? p.at : 0, done: false };
  } catch {
    return null;
  }
}

/** What the start that follows an unfinished one says */
export function safeStartMessage(last: StartupProgress): string {
  const when = last.at ? ` (${new Date(last.at).toLocaleString()})` : '';
  return `The last start didn't finish: it stopped at "${last.step}"${when}. This start skipped the saved review and the launch review so the app could open.`;
}

/**
 * Keeps the start's progress as it goes (LYR-230). Two things made the next start report a freeze that wasn't one:
 * - Only some steps were written, so whatever ran after the last one written (opening the screens, the update
 *   resume, the saved review read, Books mode) was blamed on it, e.g. "known words move", a step that's done in
 *   a few milliseconds.
 * - Leaving the app while it opened (closing it, or switching away) counted as a start that froze. A frozen start
 *   can't hear that it was left, so hearing it means the app was still running: it's no freeze, and the next start
 *   needn't skip anything. A step after coming back counts again.
 */
export function createStartupProgress(write: (progress: StartupProgress) => void, clock: () => number = Date.now) {
  let step = 'starting';
  let finished = false;
  return {
    /** The start moved on to `name` */
    mark(name: string) {
      step = name;
      finished = false;
      write({ step, at: clock(), done: false });
    },
    /** The app opened: the next start is a normal one */
    done() {
      finished = true;
      write({ step: 'open', at: clock(), done: true });
    },
    /** The app went to the background before it opened */
    left() {
      if (!finished) write({ step: `left at ${step}`, at: clock(), done: true });
    },
    /**
     * An error took the crash screen while the app was still opening (LYR-232). The crash screen already says
     * what went wrong, and it stops the start and the app's own handlers, so leaving or reloading from it was
     * left behind as a start that froze at its last step: the next start showed that instead, in place of
     * the real error. A crash is no freeze, so the next start is a normal one.
     */
    crashed() {
      if (!finished) write({ step: `crashed at ${step}`, at: clock(), done: true });
    },
    /** The step the start is on */
    current: () => step,
  };
}
