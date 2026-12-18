import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { reviewSkillRows } from '../utils/reviewSkillRows';
import { SKILL_ICONS, SKILL_NAMES } from '../utils/skills';
import { Text } from './Text';

/**
 * The reviewed word's four skills at the bottom of a quiz: icon, name, a bar in two halves and the
 * points. The skill this quiz trains is bold. Reads the saved word so the points follow each answer.
 */
export default function ReviewSkillsStrip({ entry, typeId }: { entry: WordEntry; typeId?: string }) {
  const saved = useStore((s) => s.words.find((w) => w.id === entry.id));
  const rows = reviewSkillRows(saved ?? entry, typeId);
  return (
    <View style={styles.container} accessibilityLabel="Skills of this word">
      {rows.map((r) => (
        <View key={r.skill} style={[styles.cell, r.note === 'Off' || r.note === 'No audio' ? styles.faded : null]}>
          <Ionicons name={SKILL_ICONS[r.skill] as any} size={16} color={r.active ? Colors.primaryLight : Colors.textMuted} />
          <Text style={[styles.name, r.active && styles.nameOn]} numberOfLines={1}>{SKILL_NAMES[r.skill]}</Text>
          {r.note ? (
            <Text style={styles.note} numberOfLines={1}>{r.note}</Text>
          ) : (
            <>
              <View style={styles.bar}>
                <View style={styles.half}><View style={[styles.fill, { width: `${Math.min(100, r.points * 2)}%` }]} /></View>
                <View style={styles.half}><View style={[styles.fill, { width: `${Math.max(0, r.points * 2 - 100)}%` }]} /></View>
              </View>
              <Text style={styles.value} numberOfLines={1}>{String(r.points)}</Text>
            </>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, rowGap: 8, columnGap: 14 },
  cell: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  faded: { opacity: 0.55 },
  name: { fontSize: 12, color: Colors.textSecondary, flexShrink: 1, minWidth: 54 },
  nameOn: { color: Colors.text, fontWeight: '700' },
  bar: { flex: 1, flexDirection: 'row', gap: 2 },
  half: { flex: 1, height: 5, borderRadius: 3, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryLight, borderRadius: 3 },
  value: { fontSize: 12, color: Colors.textSecondary, textAlign: 'right', flexShrink: 0, minWidth: 22 },
  note: { flex: 1, fontSize: 12, color: Colors.textMuted, textAlign: 'right' },
});
