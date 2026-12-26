import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useSyncStatus } from '../services/sync/cloudSync';
import { timeAgo } from './AccountCard';
import { Text } from './Text';
import type { SettingsTab } from '../utils/panelTabs';
import { accountStatus, shownAccount, type StatusTone } from '../utils/accountStatus';

const TONE_COLORS: Record<StatusTone, string> = {
  muted: Colors.textMuted,
  busy: Colors.primaryLight,
  warning: Colors.warning,
  ok: Colors.success,
};

/**
 * The sidebar's account line: avatar, name and how syncing went, with the Settings cog beside it.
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

  return (
    <View style={[styles.row, compact && styles.column]}>
      <Pressable
        style={({ pressed }) => [styles.account, compact && styles.accountCompact, pressed && styles.pressed]}
        onPress={() => onOpenSettings('general')}
        accessibilityRole="button"
        accessibilityLabel={`${user_?.displayName ?? (user_ ? 'Signed in' : 'Not signed in')}, ${status}. Open Settings`}
      >
        {user_?.photoURL ? (
          <Image source={{ uri: user_.photoURL }} style={styles.avatar} />
        ) : (
          <Ionicons name="person-circle-outline" size={34} color={Colors.textSecondary} />
        )}
        {/* Collapsed (LYR-248): the sync status is the dot on the avatar */}
        {compact ? (
          <View style={[styles.badge, { backgroundColor: dot }]} />
        ) : (
        <View style={styles.flex}>
          <Text style={styles.name}>
            {user_ ? (user_.displayName ?? 'Signed in') : authReady ? 'Not signed in' : 'Loading account…'}
          </Text>
          <View style={styles.statusRow}>
            <View style={[styles.dot, { backgroundColor: dot }]} />
            <Text style={styles.status}>
              {status}
            </Text>
          </View>
        </View>
        )}
      </Pressable>
      <TouchableOpacity {...shortcut(',')} style={styles.cog} onPress={() => onOpenSettings()} accessibilityRole="button" accessibilityLabel="Settings">
        <Ionicons name="settings-outline" size={20} color={Colors.primaryLight} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  account: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44 },
  pressed: { opacity: 0.7 },
  column: { flexDirection: 'column' },
  // Just the avatar, with the status dot on its lower right corner
  accountCompact: { flex: 0, width: 34, minHeight: 34, gap: 0 },
  badge: { position: 'absolute', right: -2, bottom: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: Colors.surface },
  flex: { flex: 1 },
  avatar: { width: 34, height: 34, borderRadius: 17 },
  name: { fontSize: 15, fontWeight: '600', color: Colors.text },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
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
