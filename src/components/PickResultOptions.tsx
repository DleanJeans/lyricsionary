import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { resolvePickResultView, type PickResultOption, type PickResultView } from '../utils/pickResult';
import { Text } from './Text';

/** The pick result view in use: the saved choice, or the platform's default */
export const usePickResultView = (): PickResultView => resolvePickResultView(useStore((s) => s.pickResultView), Platform.OS);

/** Switches the pick result between the chip row (Compact) and the options growing into their meanings (Meanings, LYR-163), remembered on this device */
export function PickViewSwitch({ view }: { view: PickResultView }) {
  const setView = useStore((s) => s.setPickResultView);
  const toMeanings = view === 'compact';
  return (
    <TouchableOpacity
      onPress={() => setView(toMeanings ? 'meanings' : 'compact')}
      hitSlop={8}
      style={[styles.switch, toMeanings && styles.switchIcon]}
      accessibilityRole="button"
      accessibilityLabel={toMeanings ? 'Show each option with its meaning' : 'Show the options as a compact row'}
    >
      <Ionicons name={toMeanings ? 'list' : 'contract'} size={14} color={Colors.primaryLight} />
      {/* Meanings is just its icon; Compact, shown with the grid, keeps its word */}
      {toMeanings ? null : <Text style={styles.switchText}>Compact</Text>}
    </TouchableOpacity>
  );
}

/** Compact view: the options as a chip row at the bottom of the word card, with the switch at its end */
export function PickOptionChips({ options }: { options: PickResultOption[] }) {
  return (
    <View style={styles.chipRow}>
      {options.map((o, i) => (
        <View key={`${i}-${o.text}`} style={[styles.chip, o.state === 'right' && styles.chipRight, o.state === 'wrong' && styles.chipWrong]} accessibilityLabel={`${o.text}${o.state === 'right' ? ', the answer' : o.state === 'wrong' ? ', your pick' : ''}`}>
          <Text style={[styles.chipText, o.state === 'right' && styles.chipTextRight, o.state === 'wrong' && styles.chipTextWrong, o.state === 'other' && styles.chipTextOther]} numberOfLines={2}>
            {o.text}
          </Text>
          {o.state === 'right' && <Ionicons name="checkmark-circle" size={13} color={Colors.success} />}
          {o.state === 'wrong' && <Ionicons name="close-circle" size={13} color={Colors.danger} />}
        </View>
      ))}
      <PickViewSwitch view="compact" />
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: 'rgba(108, 92, 231, 0.16)' },
  switchIcon: { paddingHorizontal: 10 },
  switchText: { fontSize: 13, fontWeight: '600', color: Colors.primaryLight },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.08)' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', borderRadius: 14, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 10, paddingVertical: 4 },
  chipRight: { borderColor: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.14)' },
  chipWrong: { borderColor: Colors.danger, backgroundColor: 'rgba(255, 107, 107, 0.14)' },
  chipText: { flexShrink: 1, fontSize: 14, color: Colors.text },
  chipTextRight: { fontWeight: '700' },
  chipTextWrong: { textDecorationLine: 'line-through' },
  chipTextOther: { color: Colors.textSecondary },
});
