import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useSyncStatus } from '../services/sync/cloudSync';
import { timeAgo } from './AccountCard';
import { Text } from './Text';

/**
 * The sidebar's account line: avatar, name and how syncing went, with the Settings cog beside it.
 * The whole line opens Settings too, where the full account card is.
 */
export default function SidebarAccountRow({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { user, syncing, lastSyncAt, error } = useSyncStatus();
  const [now, setNow] = useState(Date.now());
  // Keeps "Synced 2 min ago" current
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const status = !user
    ? 'Sign in to back up and sync'
    : syncing
      ? 'Syncing…'
      : error
        ? "Couldn't sync"
        : lastSyncAt
          ? `Synced ${timeAgo(lastSyncAt, now)}`
          : 'Not synced yet';
  const dot = !user ? Colors.textMuted : error ? Colors.warning : syncing ? Colors.primaryLight : Colors.success;

  return (
    <View style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.account, pressed && styles.pressed]}
        onPress={onOpenSettings}
        accessibilityRole="button"
        accessibilityLabel={`${user?.displayName ?? 'Not signed in'}, ${status}. Open Settings`}
      >
        {user?.photoURL ? (
          <Image source={{ uri: user.photoURL }} style={styles.avatar} />
        ) : (
          <Ionicons name="person-circle-outline" size={34} color={Colors.textSecondary} />
        )}
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>
            {user ? (user.displayName ?? 'Signed in') : 'Not signed in'}
          </Text>
          <View style={styles.statusRow}>
            <View style={[styles.dot, { backgroundColor: dot }]} />
            <Text style={styles.status} numberOfLines={1}>
              {status}
            </Text>
          </View>
        </View>
      </Pressable>
      <TouchableOpacity style={styles.cog} onPress={onOpenSettings} accessibilityRole="button" accessibilityLabel="Settings">
        <Ionicons name="settings-outline" size={20} color={Colors.primaryLight} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  account: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  pressed: { opacity: 0.7 },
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
