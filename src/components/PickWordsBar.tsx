import React, { useState, useSyncExternalStore } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Colors, ui } from '../constants/theme';
import type { PickedChange, SkillWord } from '../utils/skills';
import type { WordPicks } from '../utils/wordPicks';
import { PickedSkillBars } from './WordSkills';

/**
 * Pick mode's bar (Learn's check-all pill, and the Read screen's, LYR-214): how many words are picked, and a
 * "Set to" menu that drops down with the skill bars, score ring and Ignore. Closing it ends pick mode.
 * It follows the picks itself, so a tap on a word doesn't draw the screen around it again (LYR-330)
 */
export default function PickWordsBar({
  picks,
  getWords,
  onClose,
  onSet,
  onIgnore,
}: {
  picks: Pick<WordPicks<unknown>, 'onPicks' | 'size'>;
  /** The picked words, saved or not, for the menu's bars */
  getWords: () => SkillWord[];
  onClose: () => void;
  onSet: (change: PickedChange) => void;
  onIgnore: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const count = useSyncExternalStore(picks.onPicks, picks.size, picks.size);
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
        <Text style={styles.count}>
          {count === 0 ? 'Pick multiple words' : `${count} picked`}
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
          <View style={styles.skills}>
            <PickedSkillBars words={getWords()} onSet={(change) => act(() => onSet(change))} />
          </View>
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
    width: 340,
    maxWidth: '94%',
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
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  skills: { paddingHorizontal: 12, paddingVertical: 8 },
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
