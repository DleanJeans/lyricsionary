import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { SKILL_ICONS, SKILL_NAMES, SKILLS } from '../utils/skills';
import { SKILLS_WIDTH, wordsTableColumns } from '../utils/wordsTable';
import { Text } from './Text';

/** The column names over Words' table while it shows a column per skill; the widths match WordsRowContent (LYR-437) */
export default function WordsTableHead({ showLyricLine, levelColumn }: { showLyricLine: boolean; levelColumn: boolean }) {
  const cols = wordsTableColumns(showLyricLine, 'columns');
  const width = (w: number | string) => (typeof w === 'number' ? { width: w } : styles.flex);
  return (
    <View style={styles.head}>
      <Text style={[styles.label, width(cols.word)]}>Word</Text>
      {levelColumn && <Text style={[styles.label, width(cols.level)]}>CEFR</Text>}
      <Text style={[styles.label, width(cols.score)]}>Score</Text>
      <View style={[styles.skills, { width: SKILLS_WIDTH.columns }]}>
        {SKILLS.map((s) => (
          <View key={s} style={styles.skill}>
            <Ionicons name={SKILL_ICONS[s] as any} size={15} color={Colors.primaryLight} />
            <Text style={styles.label}>{SKILL_NAMES[s]}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.label, width(cols.meaning)]}>Translation</Text>
      {cols.line && <Text style={[styles.label, styles.flex]}>Context</Text>}
      {cols.song && <Text style={[styles.label, styles.flex]}>Source</Text>}
      <Text style={[styles.label, styles.due, width(cols.due)]}>Next quiz</Text>
      <View style={styles.trash} />
    </View>
  );
}

const styles = StyleSheet.create({
  // The table's box and WordCard's cardRow padding and rowWrap gap, so the names sit over their columns
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#151526',
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  label: { fontSize: 11.5, color: Colors.textSecondary },
  flex: { flex: 1, minWidth: 0 },
  skills: { flexDirection: 'row', gap: 8 },
  skill: { width: 56, alignItems: 'center', gap: 1 },
  due: { textAlign: 'center' },
  trash: { width: 32, marginLeft: 8 },
});
