import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useSyncStatus } from '../services/sync/cloudSync';
import { timeAgo } from './AccountCard';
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
 */
export default function SidebarAccountRow({ onOpenSettings, compact = false }: { onOpenSettings: (tab?: SettingsTab) => void; compact?: boolean }) {
  const { user, cachedUser, authReady, syncing, lastSyncAt, error } = useSyncStatus();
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
  const signedOut = !compact && !user_;
  const under = signedOut && textGoesUnder(boxWidth, textWidth, AVATAR, GAP);

  const row = (
    <View style={[styles.row, compact && styles.column]}>
      <Pressable
        style={({ pressed }) => [styles.account, under && styles.accountUnder, compact && styles.accountCompact, pressed && styles.pressed]}
        onPress={() => onOpenSettings('general')}
        onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width)}
        accessibilityRole="button"
        accessibilityLabel={`${user_?.displayName ?? (user_ ? 'Signed in' : 'Not signed in')}, ${status}. Open Settings`}
      >
        {user_?.photoURL ? (
          <Image source={{ uri: user_.photoURL }} style={styles.avatar} />
        ) : (
          <Ionicons name="person-circle-outline" size={AVATAR} color={Colors.textSecondary} />
        )}
        {/* Collapsed (LYR-248): the sync status is the dot on the avatar */}
        {compact ? (
          <View style={[styles.badge, { backgroundColor: dot }]} />
        ) : signedOut ? (
          <Text style={styles.signedOut} onLayout={(e) => setTextWidth(e.nativeEvent.layout.width)}>
            {status}
          </Text>
        ) : (
          <Text style={styles.name}>{user_?.displayName ?? 'Signed in'}</Text>
        )}
      </Pressable>
      <TouchableOpacity {...shortcut(',')} style={styles.cog} onPress={() => onOpenSettings()} accessibilityRole="button" accessibilityLabel="Settings">
        <Ionicons name="settings-outline" size={20} color={Colors.primaryLight} />
      </TouchableOpacity>
    </View>
  );
  if (compact || signedOut) return row;

  return (
    <View>
      {row}
      {/* Under the cog too, so it has the sidebar's whole width and stays on one line. The row above reads it out */}
      <Pressable style={styles.statusRow} onPress={() => onOpenSettings('general')} accessible={false} focusable={false}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text style={styles.status}>{status}</Text>
      </Pressable>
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
  avatar: { width: 34, height: 34, borderRadius: 17 },
  name: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.text },
  // Never squeezed beside the avatar, so its measured width is the one line's (LYR-510)
  signedOut: { flexShrink: 0, fontSize: 13, color: Colors.textSecondary },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  status: { flex: 1, fontSize: 12, color: Colors.textSecondary },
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
