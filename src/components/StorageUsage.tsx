import AsyncStorage from '@react-native-async-storage/async-storage';
import { DrawerStatusContext } from '@react-navigation/drawer';
import { Ionicons } from '@expo/vector-icons';
import React, { useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { flushWrites } from '../services/storageWrites';
import { formatBytes, storageUsage, type UsageGroup } from '../utils/storageUsage';
import AnimatedHeight from './AnimatedHeight';
import { Text } from './Text';

const BAR_COLORS = [Colors.primary, Colors.secondary, Colors.masteryRecognized, Colors.masteryKnown, Colors.blue, Colors.masteryRecalled, Colors.textMuted];

/** In the sidebar's Your data: how much room the saved data takes, in one bar split by kind */
export default function StorageUsage() {
  // useDrawerStatus throws outside a drawer (the wide web layout shows this in the tab bar), so read the context and count as open there
  const open = useContext(DrawerStatusContext) !== 'closed';
  const [expanded, setExpanded] = useState(false);
  const turn = useSharedValue(0);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 180}deg` }],
  }));
  const toggle = () => {
    turn.value = withTiming(expanded ? 0 : 1, { duration: 220 });
    setExpanded(!expanded);
  };
  const [usage, setUsage] = useState<{
    total: number;
    groups: UsageGroup[];
  } | null>(null);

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
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel="Storage breakdown" style={styles.toggle}>
        <View style={styles.header}>
          <Text style={styles.title}>Storage</Text>
          <View style={styles.totalWrap}>
            <Text style={styles.total}>{formatBytes(usage.total)}</Text>
            <Animated.View style={chevronStyle}>
              <Ionicons name="chevron-down" size={14} color={Colors.textSecondary} />
            </Animated.View>
          </View>
        </View>
        <View style={styles.bar}>
          {usage.groups.map((g, i) => (
            <View
              key={g.label}
              style={{
                flex: g.bytes,
                backgroundColor: BAR_COLORS[i % BAR_COLORS.length],
              }}
            />
          ))}
        </View>
      </Pressable>
      <AnimatedHeight>
        {expanded && (
          <View style={styles.rows}>
            {usage.groups.map((g, i) => (
              <View key={g.label} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: BAR_COLORS[i % BAR_COLORS.length] }]} />
                <Text style={styles.label}>{g.label}</Text>
                <Text style={styles.size}>{formatBytes(g.bytes)}</Text>
              </View>
            ))}
          </View>
        )}
      </AnimatedHeight>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {},
  toggle: { gap: 6 },
  totalWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rows: { gap: 6, paddingTop: 6 },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  title: { fontSize: 13, color: Colors.textSecondary },
  total: { fontSize: 13, color: Colors.text, fontWeight: '600' },
  bar: {
    flexDirection: 'row',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    gap: 1,
    backgroundColor: Colors.surfaceLight,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { flex: 1, fontSize: 12, color: Colors.textSecondary },
  size: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
