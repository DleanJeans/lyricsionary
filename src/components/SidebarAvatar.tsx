import React from 'react';
import { useProfileRows } from '../hooks/useProfileRows';
import { useSyncStatus } from '../services/sync/cloudSync';
import { shownAccount } from '../utils/accountStatus';
import ProfileAvatar from './ProfileAvatar';

/** The picture on the sidebar's account row and on its button in the phone's bar (LYR-609): the open profile's, or the account's */
export default function SidebarAvatar({ size }: { size: number }) {
  const { user, cachedUser, authReady } = useSyncStatus();
  const profiles = useProfileRows();
  const shown = profiles && profiles.rows.length > 1 ? profiles.open : null;
  return <ProfileAvatar profile={shown?.profile} photoURL={shownAccount(user, cachedUser, authReady)?.photoURL} size={size} />;
}
