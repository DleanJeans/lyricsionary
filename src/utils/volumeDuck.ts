/**
 * Lowers a player's volume while something else plays over it (a listening quiz's recording over the
 * Spotify song), then puts the user's own volume back. Pure, so it can be tested without Spotify.
 *
 * - The volume read before the first duck is the one restored; ducking again while ducked (rapid replays)
 *   never reads the lowered volume as the user's own.
 * - restore() waits a moment so a replay right after a clip ends keeps it ducked instead of bouncing.
 * - A safety timer restores it even if the clip never reports its end; restoreNow() is for unmount.
 * - Every call is queued one after another and never throws: a failed call just leaves the volume alone.
 */
export interface VolumeDuckDeps {
  /** The current volume 0-100, or null when it can't be set (nothing playing, phone blocks it, etc.) */
  getVolume: () => Promise<number | null>;
  setVolume: (percent: number) => Promise<unknown>;
  /** Share of the user's volume to drop to, 0-1 */
  ratio?: number;
  /** How long restore() waits for another replay */
  restoreDelayMs?: number;
  /** Restores anyway after this long */
  maxDuckMs?: number;
}

export interface VolumeDucker {
  duck: () => Promise<void>;
  restore: () => Promise<void>;
  restoreNow: () => Promise<void>;
  /** The volume to restore, or null when not ducked */
  saved: () => number | null;
}

export function duckedVolume(volume: number, ratio: number): number {
  return Math.max(0, Math.min(100, Math.round(volume * ratio)));
}

export function createVolumeDucker({ getVolume, setVolume, ratio = 0.3, restoreDelayMs = 700, maxDuckMs = 20000 }: VolumeDuckDeps): VolumeDucker {
  let saved: number | null = null;
  let restoreTimer: ReturnType<typeof setTimeout> | null = null;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<void> = Promise.resolve();
  const run = (op: () => Promise<void>) => {
    queue = queue.then(op).catch(() => {});
    return queue;
  };
  const clearTimers = () => {
    if (restoreTimer) clearTimeout(restoreTimer);
    if (safetyTimer) clearTimeout(safetyTimer);
    restoreTimer = safetyTimer = null;
  };

  const doRestore = async () => {
    clearTimers();
    if (saved === null) return;
    const volume = saved;
    saved = null;
    await setVolume(volume);
  };

  const restoreNow = () => run(doRestore);

  const duck = () => {
    if (restoreTimer) clearTimeout(restoreTimer);
    restoreTimer = null;
    return run(async () => {
      if (saved === null) {
        const volume = await getVolume();
        // Already quiet (or can't be set): nothing to lower
        if (volume === null || volume < 5) return;
        saved = volume;
        try {
          await setVolume(duckedVolume(volume, ratio));
        } catch (e) {
          saved = null;
          throw e;
        }
      }
      if (safetyTimer) clearTimeout(safetyTimer);
      safetyTimer = setTimeout(() => void restoreNow(), maxDuckMs);
    });
  };

  const restore = () => {
    if (restoreTimer) clearTimeout(restoreTimer);
    restoreTimer = setTimeout(() => void restoreNow(), restoreDelayMs);
    return Promise.resolve();
  };

  return { duck, restore, restoreNow, saved: () => saved };
}
