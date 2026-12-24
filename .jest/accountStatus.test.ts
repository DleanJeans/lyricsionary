import { accountStatus, isOfflineError, shownAccount } from '../src/utils/accountStatus';

const me = { uid: 'u', displayName: 'Vụ', email: 'a@b.c', photoURL: null };
const base = { user: null, cachedUser: null, authReady: true, syncing: false, error: null, lastSyncAt: null, ago: () => '2 min ago' };

describe('Account status', () => {
  it('shows the remembered account until Firebase confirms the sign-in', () => {
    expect(shownAccount(null, me, false)).toBe(me);
    expect(accountStatus({ ...base, cachedUser: me, authReady: false })).toEqual({ text: 'Loading…', tone: 'busy' });
  });

  it('says offline, not "Not signed in", when the remembered account has no internet', () => {
    const s = accountStatus({ ...base, cachedUser: me, authReady: false, error: 'Failed to get document because the client is offline.' });
    expect(s).toEqual({ text: 'Offline', tone: 'warning' });
  });

  it('shows Not signed in only once Firebase says nobody is', () => {
    expect(shownAccount(null, me, true)).toBeNull();
    expect(accountStatus(base).text).toBe('Sign in to back up and sync');
    expect(accountStatus({ ...base, authReady: false }).text).toBe('Checking account…');
  });

  it('keeps syncing for a slow connection and warns for no internet once signed in', () => {
    expect(accountStatus({ ...base, user: me, syncing: true }).text).toBe('Syncing…');
    expect(accountStatus({ ...base, user: me, error: 'unavailable' })).toEqual({ text: 'Offline, will sync later', tone: 'warning' });
    expect(accountStatus({ ...base, user: me, error: 'permission-denied' }).text).toBe("Couldn't sync");
    expect(accountStatus({ ...base, user: me, lastSyncAt: 1 }).text).toBe('Synced 2 min ago');
  });

  it('recognises network errors', () => {
    expect(isOfflineError('Network request failed')).toBe(true);
    expect(isOfflineError(null)).toBe(false);
  });
});
