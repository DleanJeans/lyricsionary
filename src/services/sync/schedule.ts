/** When cloud sync runs, apart from right after sign-in */

/** Coming back to the app after this long syncs, to bring other devices' changes */
export const PERIOD_MS = 5 * 60_000;
/** How long after a save (each quiz answer, a song or word saved or edited) the sync waits, so saves a moment apart go in one sync */
export const CHANGE_DELAY_MS = 3_000;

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
