import React from 'react';
import { StyleSheet } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { Text } from './Text';

/** "+25" beside a quiz's type: the points a right answer adds (LYR-620) */
export default function WorthPill({ points }: { points: number }) {
  return (
    <Text style={[styles.pill, !points && styles.none]} accessibilityLabel={`Worth ${points} points`}>
      +{points}
    </Text>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: 'center', overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 1, borderRadius: Radius.badge, backgroundColor: Colors.surfaceLight, fontSize: 12, fontWeight: '700', color: Colors.primaryLight },
  none: { color: Colors.textMuted },
});
