import type { CloudUser } from '../cloudAuth';
import { openProfile } from './openProfile';
import { readFromMain } from './raw/rawStore';
import { changeProfileList, readProfileList } from './list';
import { accountOf, MAIN_PROFILE, profileName, type ProfileList } from './types';

/**
 * Each profile is linked with one Google account only, and each account with one profile (LYR-602), so no account
 * ever syncs two profiles. The link is made at the first sign-in and stays after signing out, until the profile is
 * removed.
 */

/** Signing in was refused; the message says why, for the Account card */
export class AccountRefused extends Error {}

/** What the cloud says of an account that isn't linked here yet */
export interface CloudMark {
  /** Whether an added profile synced it, on any device */
  isAdded: () => Promise<boolean>;
  /** Whether anything is synced to it */
  hasRecords: () => Promise<boolean>;
  /** Notes in the cloud that this account is an added profile's */
  markAdded: () => Promise<void>;
}

/** The account the first profile used before links were kept, from what its last sign-in or sync left behind */
async function accountOfMainBefore(): Promise<{ uid: string; email: string | null } | null> {
  for (const key of ['@lyricsionary_cached_user', '@lyricsionary_sync_state']) {
    const json = await readFromMain(key);
    if (!json) continue;
    const saved = JSON.parse(json) as { uid?: unknown; email?: unknown } | null;
    if (typeof saved?.uid === 'string') return { uid: saved.uid, email: typeof saved.email === 'string' ? saved.email : null };
  }
  return null;
}

const called = (email: string | null | undefined) => email ?? 'This account';
const nameOf = (list: ProfileList, id: string) => (id === MAIN_PROFILE && !list.mainName ? 'your own profile' : profileName(list, id));

/**
 * Links the account with the open profile, or throws AccountRefused. `restored`: the sign-in is the one this
 * profile already had, not a new one. Fails (and links nothing) when the cloud can't be asked.
 */
export async function claimAccount(user: Pick<CloudUser, 'uid' | 'email'>, cloud: CloudMark, { restored = false } = {}): Promise<void> {
  const open = await openProfile();
  await changeProfileList(async (saved) => {
    let list = saved;
    // The first profile's account from before this build is linked first, so no other profile can take it
    if (!accountOf(list, MAIN_PROFILE)) {
      const before = open === MAIN_PROFILE && restored ? { uid: user.uid, email: user.email } : await accountOfMainBefore();
      if (before && !list.accounts[before.uid]) list = { ...list, accounts: { ...list.accounts, [before.uid]: { profile: MAIN_PROFILE, email: before.email } } };
    }
    const holder = list.accounts[user.uid];
    if (holder && holder.profile !== open) {
      throw new AccountRefused(`${called(user.email)} is linked with ${nameOf(list, holder.profile)}. Pick another account here.`);
    }
    if (holder) return { list: holder.email === user.email ? list : withAccount(list, user, open), result: undefined };
    const linked = accountOf(list, open);
    if (linked) {
      throw new AccountRefused(`${open === MAIN_PROFILE ? 'Your profile' : nameOf(list, open)} is linked with ${linked.email ?? 'another account'}. To sync ${user.email ?? 'this one'}, add a profile for it.`);
    }
    // Not linked on this device: it may be another profile's on another one
    const isAdded = await cloud.isAdded();
    if (open === MAIN_PROFILE) {
      if (isAdded) throw new AccountRefused(`${called(user.email)} belongs to an added profile on another device. Add a profile here to sync it.`);
    } else if (!isAdded) {
      if (await cloud.hasRecords()) throw new AccountRefused(`${called(user.email)} already syncs your own profile on another device. Pick another account here.`);
      await cloud.markAdded();
    }
    return { list: withAccount(list, user, open), result: undefined };
  });
}

const withAccount = (list: ProfileList, user: Pick<CloudUser, 'uid' | 'email'>, profile: string): ProfileList => ({
  ...list,
  accounts: { ...list.accounts, [user.uid]: { profile, email: user.email ?? null } },
});

/** Whether the open profile may sync with this account, read again before each sync. Unreadable counts as no */
export async function mayUseAccount(uid: string): Promise<boolean> {
  try {
    const open = await openProfile();
    return (await readProfileList()).accounts[uid]?.profile === open;
  } catch {
    return false;
  }
}

/** Whether this Google account is another profile's, by its address: Drive must not be opened with it */
export async function isOtherProfilesEmail(email: string): Promise<boolean> {
  const open = await openProfile();
  const same = (a: string | null) => a?.toLowerCase() === email.toLowerCase();
  return Object.values((await readProfileList()).accounts).some((a) => a.profile !== open && same(a.email));
}
