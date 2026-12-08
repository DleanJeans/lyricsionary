/** When cloud sync runs, apart from right after sign-in */

/** A sync this long after the last one brings other devices' changes, while the app is open */
export const PERIOD_MS = 5 * 60_000;
/** How long after a save the sync waits for more, so a run of quiz answers goes up in one sync */
export const CHANGE_DELAY_MS = 15_000;

export interface ScheduleState {
  /** Something was saved here since the last sync started */
  dirty: boolean;
  lastSyncAt: number | null;
  now: number;
}

/**
 * Whether the app coming back or going away should sync: coming back only when the last sync is a
 * period old, so tabbing out and back doesn't sync each time; going away only to send unsent saves
 */
export function syncOnAppState(appState: string, s: ScheduleState): boolean {
  if (appState === 'active') return s.lastSyncAt === null || s.now - s.lastSyncAt >= PERIOD_MS;
  return s.dirty;
}

/** Whether the every-period check should sync now, while the app is open */
export function syncOnTick(active: boolean, s: ScheduleState): boolean {
  return active && (s.lastSyncAt === null || s.now - s.lastSyncAt >= PERIOD_MS);
}
