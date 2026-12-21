import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { HINT_COST } from '../utils/skills';
import BusyTouchable from './BusyTouchable';
import { Text } from './Text';

/**
 * One hint of a speaking answer: what it shows and its 5 points, greyed out once taken. Shared by
 * Say the missing word's hints (LYR-201) and the review's say-it row (LYR-205).
 */
export default function HintButton({ icon, label, used, costs, onPress }: { icon: string; label: string; used: boolean; costs: boolean; onPress: () => void }) {
  return (
    <BusyTouchable
      spinnerColor={Colors.primaryLight}
      onPress={onPress}
      disabled={used}
      hitSlop={4}
      style={[ui.outlineButtonCompact, styles.hint, used && styles.used]}
      accessibilityRole="button"
      accessibilityState={{ disabled: used }}
      accessibilityLabel={`Hint: ${label.toLowerCase()}${costs ? `, costs ${HINT_COST} points` : ''}${used ? ', taken' : ''}`}
    >
      <Ionicons name={icon as any} size={15} color={used ? Colors.textMuted : Colors.primaryLight} />
      <Text style={[ui.outlineCompactText, used && { color: Colors.textMuted }]}>{label}</Text>
      {costs ? <Text style={[styles.cost, used && styles.struck]}>−{HINT_COST}</Text> : null}
    </BusyTouchable>
  );
}

const styles = StyleSheet.create({
  hint: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  used: { borderColor: Colors.border },
  cost: { fontSize: 13, fontWeight: '500', color: Colors.textMuted },
  struck: { textDecorationLine: 'line-through' },
});
