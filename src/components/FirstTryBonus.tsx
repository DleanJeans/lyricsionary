import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/** What a Speaking quiz's first try is worth, above its mic (LYR-603); a wrong try uses it up */
export default function FirstTryBonus({ label, missed }: { label: string; missed: boolean }) {
  const color = missed ? Colors.textMuted : Colors.warning;
  return (
    <View style={styles.row}>
      <Ionicons name={missed ? 'close' : 'flash'} size={14} color={color} />
      <Text style={[styles.label, { color }]}>{missed ? 'First try bonus missed' : label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { flex: 1, fontSize: 13, lineHeight: 17, fontWeight: '700' },
});
