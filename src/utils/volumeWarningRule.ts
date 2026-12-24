export const LOW_VOLUME = 0.15;
export const COOLDOWN_MS = 60_000;
/** A second tap within this long of the previous one counts as a quick repeat and warns again. */
export const QUICK_TAP_MS = 8_000;

/** The toast to show for this volume, or null if it is fine. A quick repeat tap skips the once-a-minute cooldown. */
export function volumeWarning(volume: number, now: number, lastWarned: number, lastPlay: number): string | null {
  if (volume >= LOW_VOLUME) return null;
  const quickRepeat = now - lastPlay < QUICK_TAP_MS;
  if (!quickRepeat && now - lastWarned < COOLDOWN_MS) return null;
  return volume <= 0 ? 'Device sound is muted' : 'Device sound is very low';
}
