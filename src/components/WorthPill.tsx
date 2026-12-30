import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { Text } from './Text';

/** "+25" beside a quiz's type: the points a right answer adds (LYR-620). `icon` says what else sent it: quick, or said */
export default function WorthPill({ points, flying, icon }: { points: number; /** Solid, on its way to the points */ flying?: boolean; icon?: string }) {
  const pill = (
    <Text style={[styles.pill, !points && styles.none, flying && styles.flying, icon && styles.bare]} accessibilityLabel={`Worth ${points} points`}>
      +{points}
    </Text>
  );
  if (!icon) return pill;
  return (
    <View style={[styles.row, flying && styles.flying]}>
      <Ionicons name={icon as any} size={12} color={flying ? Colors.white : Colors.primaryLight} />
      {pill}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: 'center', overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 1, borderRadius: Radius.badge, backgroundColor: Colors.surfaceLight, fontSize: 12, fontWeight: '700', color: Colors.primaryLight },
  none: { color: Colors.textMuted },
  flying: { backgroundColor: Colors.primary, color: Colors.white },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'center', paddingLeft: 6, borderRadius: Radius.badge, backgroundColor: Colors.surfaceLight },
  bare: { paddingLeft: 0, backgroundColor: 'transparent' },
});
