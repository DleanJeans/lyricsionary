import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useSyncStatus } from '../services/sync/cloudSync';
import { useProfileRows } from '../hooks/useProfileRows';
import { timeAgo } from './AccountCard';
import SidebarAvatar from './SidebarAvatar';
import { useNewApk } from '../store/useNewApk';
import ProfileMenu from './ProfileMenu';
import { Text } from './Text';
import type { SettingsTab } from '../utils/panelTabs';
import { accountStatus, shownAccount, textGoesUnder, type StatusTone } from '../utils/accountStatus';

const AVATAR = 34;
const GAP = 7;

const TONE_COLORS: Record<StatusTone, string> = {
  muted: Colors.textMuted,
  busy: Colors.primaryLight,
  warning: Colors.warning,
  ok: Colors.success,
};

/**
 * The sidebar's account line: avatar and name with the Settings cog beside them, and how syncing went on a
 * full-width line below. Signed out, only that gray text shows, beside the avatar (LYR-510).
 * The name opens Settings on General, where the full account card is; the cog opens the tab used last (LYR-306).
 * Once there's more than one profile (LYR-602) the name is the open profile's, and opens the list of them, over the
 * row with `listAbove` (at the bottom of a wide screen's sidebar).
 */
export default function SidebarAccountRow({ onOpenSettings, compact = false, listAbove }: { onOpenSettings: (tab?: SettingsTab) => void; compact?: boolean; listAbove?: boolean }) {
  const { user, cachedUser, authReady, syncing, lastSyncAt, error } = useSyncStatus();
  const newApk = useNewApk();
  const [now, setNow] = useState(Date.now());
  // Keeps "Synced 2 min ago" current
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const { text: status, tone } = accountStatus({ user, cachedUser, authReady, syncing, error, lastSyncAt, ago: (at) => timeAgo(at, now) });
  const user_ = shownAccount(user, cachedUser, authReady);
  const dot = TONE_COLORS[tone];
  const [boxWidth, setBoxWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const profiles = useProfileRows();
  // With only the first profile nothing changes here
  const shown = profiles && profiles.rows.length > 1 ? profiles : null;
  const [listOpen, setListOpen] = useState(false);
  const name = shown?.open.name ?? user_?.displayName ?? 'Signed in';
  const signedOut = !compact && !user_ && !shown;
  const under = signedOut && textGoesUnder(boxWidth, textWidth, AVATAR, GAP);

  const row = (
    <View style={[styles.row, compact && styles.column]}>
      <Pressable
        style={({ pressed }) => [styles.account, under && styles.accountUnder, compact && styles.accountCompact, pressed && styles.pressed]}
        onPress={() => (shown && !compact ? setListOpen(!listOpen) : onOpenSettings('general'))}
        onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width)}
        accessibilityRole="button"
        accessibilityState={shown && !compact ? { expanded: listOpen } : undefined}
        accessibilityLabel={shown ? `Profile ${name}, ${status}. ${compact ? 'Open Settings' : 'Profiles'}` : `${user_?.displayName ?? (user_ ? 'Signed in' : 'Not signed in')}, ${status}. Open Settings`}
      >
        <SidebarAvatar size={AVATAR} />
        {/* Collapsed (LYR-248): the sync status is the dot on the avatar */}
        {compact ? (
          <View style={[styles.badge, { backgroundColor: dot }]} />
        ) : signedOut ? (
          <Text style={styles.signedOut} onLayout={(e) => setTextWidth(e.nativeEvent.layout.width)}>
            {status}
          </Text>
        ) : (
          <>
            <Text style={styles.name}>{name}</Text>
            {shown && <Ionicons name={listOpen ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.textSecondary} />}
          </>
        )}
      </Pressable>
      <TouchableOpacity {...shortcut(',')} style={styles.cog} onPress={() => onOpenSettings()} accessibilityRole="button" accessibilityLabel={newApk ? 'Settings, new app build' : 'Settings'}>
        <Ionicons name="settings-outline" size={20} color={Colors.primaryLight} />
        {newApk && <View style={styles.newDot} />}
      </TouchableOpacity>
    </View>
  );
  if (compact || signedOut) return row;

  const list = shown && listOpen && <ProfileMenu rows={shown.rows} onClose={() => setListOpen(false)} />;
  return (
    <View>
      {listAbove && list}
      {row}
      {/* Under the cog too, so it has the sidebar's whole width and stays on one line. The row above reads it out */}
      <Pressable style={styles.statusRow} onPress={() => onOpenSettings('general')} accessible={false} focusable={false}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text style={styles.status}>{status}</Text>
      </Pressable>
      {!listAbove && list}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  account: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: GAP, minHeight: 44 },
  accountUnder: { flexDirection: 'column', justifyContent: 'center', gap: 2 },
  pressed: { opacity: 0.7 },
  column: { flexDirection: 'column' },
  // Just the avatar, with the status dot on its lower right corner
  accountCompact: { flex: 0, width: AVATAR, minHeight: AVATAR, gap: 0 },
  badge: { position: 'absolute', right: -2, bottom: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: Colors.surface },
  name: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.text },
  // Never squeezed beside the avatar, so its measured width is the one line's (LYR-510)
  signedOut: { flexShrink: 0, fontSize: 13, color: Colors.textSecondary },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  status: { flex: 1, fontSize: 12, color: Colors.textSecondary },
  // A newer APK is out (LYR-668)
  newDot: { position: 'absolute', top: 6, right: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.danger },
  cog: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
