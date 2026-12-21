import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Colors, getMasteryLevelColor, ui } from '../constants/theme';
import { MASTERY_LEVELS, type MasteryLevel } from '../types';

/**
 * Pick mode's bar (Learn's check-all pill, and the Read screen's, LYR-214): how many words are picked, and a
 * "Set to" menu that drops down with the levels and Ignore. Closing it ends pick mode.
 */
export default function PickWordsBar({
  count,
  onClose,
  onSetLevel,
  onIgnore,
}: {
  count: number;
  onClose: () => void;
  onSetLevel: (level: MasteryLevel) => void;
  onIgnore: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const act = (run: () => void) => {
    setMenuOpen(false);
    run();
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        <TouchableOpacity onPress={() => act(onClose)} style={styles.close} accessibilityRole="button" accessibilityLabel="Stop picking words">
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.count} numberOfLines={1}>
          {count === 0 ? 'Pick words' : `${count} picked`}
        </Text>
        <TouchableOpacity
          onPress={() => setMenuOpen((open) => !open)}
          disabled={count === 0}
          style={[styles.button, count === 0 && { opacity: 0.4 }]}
          accessibilityRole="button"
          accessibilityLabel="Choose what to do with the picked words"
        >
          <Ionicons name="options-outline" size={18} color="#fff" />
          <Text style={styles.buttonText}>Set to</Text>
          <Ionicons name={menuOpen ? 'chevron-up' : 'chevron-down'} size={16} color="#fff" />
        </TouchableOpacity>
      </View>
      {menuOpen && count > 0 && (
        <View style={styles.menu}>
          {MASTERY_LEVELS.map((level) => (
            <TouchableOpacity
              key={level}
              onPress={() => act(() => onSetLevel(level))}
              style={styles.menuItem}
              accessibilityRole="button"
              accessibilityLabel={`Set picked words to ${level}`}
            >
              <View style={[styles.menuDot, { backgroundColor: getMasteryLevelColor(level) }]} />
              <Text style={styles.menuText}>{level}</Text>
            </TouchableOpacity>
          ))}
          <View style={styles.menuDivider} />
          <TouchableOpacity onPress={() => act(onIgnore)} style={styles.menuItem} accessibilityRole="button" accessibilityLabel="Ignore picked words">
            <Ionicons name="eye-off-outline" size={18} color={Colors.textSecondary} />
            <Text style={[styles.menuText, { color: Colors.textSecondary }]}>Ignore</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 20, elevation: 20 },
  menu: {
    position: 'absolute',
    top: '100%',
    right: 12,
    minWidth: 190,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.background,
    elevation: 20,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  menuDot: { width: 14, height: 14, borderRadius: 7 },
  menuText: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  menuDivider: { height: 1, marginVertical: 4, backgroundColor: Colors.background },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.surface,
  },
  close: { padding: 6 },
  count: { flex: 1, color: Colors.textSecondary, fontSize: 14 },
  button: ui.buttonCompact,
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
