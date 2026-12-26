import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { WordEntry } from '../types';
import { skillPercentTip } from '../utils/skillPercents';
import { reviewSkillRows, type ReviewSkillRow } from '../utils/reviewSkillRows';
import { SKILL_ICONS } from '../utils/skills';
import type { TableSkills } from '../utils/wordsTable';
import { FULL_ICONS } from './Celebration';
import { Text } from './Text';

/** A hover tooltip on web: a native title on the item itself */
function Tip({ tip, style, children }: { tip: string; style: object; children: React.ReactNode }) {
  const ref = (node: unknown) => {
    if (Platform.OS === 'web') (node as HTMLElement | null)?.setAttribute?.('title', tip);
  };
  return <View ref={ref as any} style={style} accessible accessibilityLabel={tip}>{children}</View>;
}

const isOff = (r: ReviewSkillRow) => r.note === 'Off' || r.note === 'No audio';
const isFull = (r: ReviewSkillRow) => r.points >= 100;
const isDim = (r: ReviewSkillRow) => r.note !== null || !r.points;

/** The skill's %, a lock while Meaning is too low for it, or a dash when it isn't counted */
function Value({ row }: { row: ReviewSkillRow }) {
  if (isOff(row)) return <Ionicons name="remove" size={12} color={Colors.textMuted} />;
  if (row.unlockAt !== null) return <Ionicons name="lock-closed" size={11} color={Colors.textMuted} />;
  return <Text style={[styles.value, isDim(row) && styles.valueDim, isFull(row) && styles.valueFull]}>{`${row.points}%`}</Text>;
}

/** The easy and hard halves, as on the Word Editor's Skills */
function Halves({ row }: { row: ReviewSkillRow }) {
  const fill = (percent: number) => (
    <View style={styles.half}>
      <View style={[styles.fill, transition, { width: `${percent}%`, backgroundColor: isFull(row) ? Colors.success : Colors.primaryLight }]} />
    </View>
  );
  return (
    <View style={styles.halves}>
      {fill(Math.min(100, row.points * 2))}
      {fill(Math.max(0, row.points * 2 - 100))}
    </View>
  );
}

/**
 * A saved word's four skill percents in the Words list on wide web (LYR-437): a column each under the
 * table's header, a two by two block in a narrower table, or one line on a card.
 */
export function SkillPercents({ item, layout }: { item: WordEntry; layout: TableSkills | 'line' }) {
  const rows = reviewSkillRows(item);
  if (layout === 'columns') {
    return (
      <View style={styles.columns}>
        {rows.map((r) => (
          <Tip key={r.skill} tip={skillPercentTip(r)} style={styles.column}>
            <Value row={r} />
            {r.note === null && <Halves row={r} />}
          </Tip>
        ))}
      </View>
    );
  }
  return (
    <View style={layout === 'block' ? styles.block : styles.line}>
      {rows.map((r) => (
        <Tip key={r.skill} tip={skillPercentTip(r)} style={[styles.item, layout === 'block' && styles.blockItem] as any}>
          <Ionicons
            name={isFull(r) ? FULL_ICONS[r.skill] : (SKILL_ICONS[r.skill] as any)}
            size={14}
            color={isFull(r) ? Colors.success : isDim(r) ? Colors.textMuted : Colors.primaryLight}
          />
          <Value row={r} />
        </Tip>
      ))}
    </View>
  );
}

const transition = Platform.OS === 'web' ? ({ transitionProperty: 'width', transitionDuration: '300ms' } as any) : null;

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: 8 },
  column: { width: 56, minHeight: 26, alignItems: 'center', justifyContent: 'center', gap: 4 },
  halves: { flexDirection: 'row', gap: 2, width: 44 },
  half: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  block: { flexDirection: 'row', flexWrap: 'wrap', width: 112, rowGap: 3 },
  line: { flexDirection: 'row', gap: 10, marginLeft: 'auto' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  blockItem: { width: 56 },
  value: { fontSize: 12, lineHeight: 16, color: '#D9D9E8' },
  valueDim: { color: Colors.textMuted },
  valueFull: { color: Colors.success, fontWeight: '700' },
});
