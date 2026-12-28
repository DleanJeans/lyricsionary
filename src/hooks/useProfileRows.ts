import { shownAccount } from '../utils/accountStatus';
import { useSyncStatus } from '../services/sync/cloudSync';
import { useProfiles } from '../services/profiles/list';
import { canUseProfiles } from '../services/profiles/switchProfile';
import { accountOf, listedProfiles, MAIN_PROFILE, profileName, type Profile } from '../services/profiles/types';

export interface ProfileRow {
  id: string;
  name: string;
  /** Missing on the first profile */
  profile?: Profile;
  photoURL: string | null;
  /** The Google account it's linked with */
  email: string | null;
  open: boolean;
}

/** All the profiles, the first one on top, and the open one (LYR-602). Null in a build that can't have them, or until they're known */
export function useProfileRows(): { rows: ProfileRow[]; open: ProfileRow } | null {
  const { open, list, main } = useProfiles();
  const { user, cachedUser, authReady } = useSyncStatus();
  if (!canUseProfiles || open === null) return null;
  const account = shownAccount(user, cachedUser, authReady);
  const mine = open === MAIN_PROFILE ? account : main;
  const row = (id: string, profile?: Profile): ProfileRow => ({
    id,
    profile,
    name: profileName(list, id, mine?.displayName || 'My profile'),
    photoURL: profile ? null : (mine?.photoURL ?? null),
    email: accountOf(list, id)?.email ?? null,
    open: id === open,
  });
  const rows = [row(MAIN_PROFILE), ...listedProfiles(list).map((p) => row(p.id, p))];
  return { rows, open: rows.find((r) => r.open) ?? rows[0] };
}
