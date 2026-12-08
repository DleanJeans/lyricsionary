import AsyncStorage from '@react-native-async-storage/async-storage';
import { DrawerStatusContext } from '@react-navigation/drawer';
import React, { useContext, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { flushWrites } from '../services/storageWrites';
import { formatBytes, storageUsage, type UsageGroup } from '../utils/storageUsage';
import { Text } from './Text';

const BAR_COLORS = [Colors.primary, Colors.secondary, Colors.masteryRecognized, Colors.masteryKnown, Colors.blue, Colors.masteryRecalled, Colors.textMuted];

/** In the sidebar's Your data: how much room the saved data takes, in one bar split by kind */
export default function StorageUsage() {
  // useDrawerStatus throws outside a drawer (the wide web layout shows this in the tab bar), so read the context and count as open there
  const open = useContext(DrawerStatusContext) !== 'closed';
  const [usage, setUsage] = useState<{ total: number; groups: UsageGroup[] } | null>(null);

  // Read when the sidebar opens, so it's current and costs nothing while it's closed
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      try {
        await flushWrites();
        const entries = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
        if (!cancelled) setUsage(storageUsage(entries));
      } catch (e) {
        console.warn('Could not measure storage', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!usage || usage.total === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Storage</Text>
        <Text style={styles.total}>{formatBytes(usage.total)}</Text>
      </View>
      <View style={styles.bar}>
        {usage.groups.map((g, i) => (
          <View key={g.label} style={{ flex: g.bytes, backgroundColor: BAR_COLORS[i % BAR_COLORS.length] }} />
        ))}
      </View>
      {usage.groups.map((g, i) => (
        <View key={g.label} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: BAR_COLORS[i % BAR_COLORS.length] }]} />
          <Text style={styles.label}>{g.label}</Text>
          <Text style={styles.size}>{formatBytes(g.bytes)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontSize: 13, color: Colors.textSecondary },
  total: { fontSize: 13, color: Colors.text, fontWeight: '600' },
  bar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 1, backgroundColor: Colors.surfaceLight },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { flex: 1, fontSize: 12, color: Colors.textSecondary },
  size: { fontSize: 12, color: Colors.textSecondary, fontVariant: ['tabular-nums'] },
});
