import type { CloudUser } from '../services/cloudAuth';

/** Whether a sync error means the device can't reach the cloud, as opposed to the cloud refusing */
export function isOfflineError(message: string | null): boolean {
  return message !== null && /offline|unavailable|network|failed to fetch|timed out|deadline|ENOTFOUND|connection/i.test(message);
}

/**
 * Who to show in the account row. Until Firebase has restored the sign-in (slow on launch, or no internet),
 * the account remembered from last time stands in, so a signed-in person never reads "Not signed in".
 */
export function shownAccount(user: CloudUser | null, cachedUser: CloudUser | null, authReady: boolean): CloudUser | null {
  return user ?? (authReady ? null : cachedUser);
}

export interface AccountStatusInput {
  user: CloudUser | null;
  cachedUser: CloudUser | null;
  authReady: boolean;
  syncing: boolean;
  error: string | null;
  lastSyncAt: number | null;
  /** "2 min ago" for a time, from the caller */
  ago: (at: number) => string;
}

export type StatusTone = 'muted' | 'busy' | 'warning' | 'ok';

/** Signed out on a narrow sidebar, the text goes under the avatar rather than wrapping beside it (LYR-510) */
export function textGoesUnder(boxWidth: number, textWidth: number, avatarWidth: number, gap: number): boolean {
  return boxWidth > 0 && textWidth > 0 && avatarWidth + gap + textWidth > boxWidth;
}

/** The account row's second line and the colour of its dot */
export function accountStatus(s: AccountStatusInput): { text: string; tone: StatusTone } {
  const account = shownAccount(s.user, s.cachedUser, s.authReady);
  if (!account) return { text: s.authReady ? 'Sign in to sync' : 'Checking account…', tone: s.authReady ? 'muted' : 'busy' };
  // Remembered account, sign-in not confirmed yet: slow, or no internet
  if (!s.user) return { text: s.error && isOfflineError(s.error) ? 'Offline' : 'Loading…', tone: s.error && isOfflineError(s.error) ? 'warning' : 'busy' };
  if (s.syncing) return { text: 'Syncing…', tone: 'busy' };
  if (s.error) return { text: isOfflineError(s.error) ? 'Offline, syncs later' : "Couldn't sync", tone: 'warning' };
  return s.lastSyncAt ? { text: `Synced ${s.ago(s.lastSyncAt)}`, tone: 'ok' } : { text: 'Not synced yet', tone: 'ok' };
}
