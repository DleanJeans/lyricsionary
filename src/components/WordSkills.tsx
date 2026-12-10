import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import type { WordEntry } from '../types';
import {
  availableTypes,
  countsSkill,
  isUnlocked,
  UNLOCK_MEANING,
  scoreLevel,
  SKILL_ICONS,
  SKILL_NAMES,
  SKILL_TYPE_ROWS,
  SKILL_SETTINGS,
  SKILLS,
  skillPoints,
  wordScore,
  type Skill,
  type SkillSetting,
} from '../utils/skills';
import { Text } from './Text';

const RING = 52;
const RING_WIDTH = 5;

/** The score as a ring filled a quarter per 25 points, in the color of its band */
export function ScoreRing({ score, size = RING }: { score: number; size?: number }) {
  const color = getMasteryLevelColor(scoreLevel(score));
  const quarters = Math.floor(score / 25);
  const side = (i: number) => (i < quarters ? color : Colors.surfaceLight);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`Score ${score}%`}>
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: size / 2,
            borderWidth: RING_WIDTH,
            borderTopColor: side(0),
            borderRightColor: side(1),
            borderBottomColor: side(2),
            borderLeftColor: side(3),
            transform: [{ rotate: '45deg' }],
          },
        ]}
      />
      <Text style={{ fontSize: size > 40 ? 14 : 11, fontWeight: '700', color: Colors.text }}>{`${score}%`}</Text>
    </View>
  );
}

/** A skill's bar in two halves: easy types fill the first, hard ones either */
function SkillRow({ entry, skill, editing, onEdit, onSet }: { entry: WordEntry; skill: Skill; editing: boolean; onEdit?: () => void; onSet?: (value: SkillSetting) => void }) {
  const counted = countsSkill(entry, skill);
  const points = counted ? skillPoints(entry, skill) : null;
  const locked = counted && !isUnlocked(entry, skill);
  const value = points ?? 0;
  // A locked skill still shows what it carried over from the old levels
  const note = !counted ? (skill === 'speaking' ? 'Off' : 'No audio') : locked && !value ? `Meaning ${UNLOCK_MEANING[skill]}% to unlock` : null;
  const row = (
    <View style={[styles.skillRow, !counted && styles.faded]}>
      <Ionicons name={SKILL_ICONS[skill] as any} size={18} color={Colors.primaryLight} />
      <Text style={styles.skillName}>{SKILL_NAMES[skill]}</Text>
      {note ? (
        <View style={styles.noteRow}>
          {locked && <Ionicons name="lock-closed" size={12} color={Colors.textMuted} />}
          <Text style={styles.skillNote} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{note}</Text>
        </View>
      ) : (
        <View style={styles.bar}>
          <View style={styles.half}>
            <View style={[styles.fill, { width: `${Math.min(100, value * 2)}%` }]} />
          </View>
          <View style={styles.half}>
            <View style={[styles.fill, { width: `${Math.max(0, value * 2 - 100)}%` }]} />
          </View>
        </View>
      )}
      {note ? null : locked ? (
        <View style={styles.skillValue} accessibilityLabel={`Unlocks when Meaning is ${UNLOCK_MEANING[skill]}`}>
          <Ionicons name="lock-closed" size={12} color={Colors.textMuted} style={{ alignSelf: 'flex-end' }} />
        </View>
      ) : (
        <Text style={styles.skillValue}>{String(value)}</Text>
      )}
    </View>
  );
  if (!onEdit || !counted) return row;
  return (
    <View>
      <TouchableOpacity onPress={onEdit} accessibilityRole="button" accessibilityLabel={`${SKILL_NAMES[skill]} ${value} points. Tap to set it`}>
        {row}
      </TouchableOpacity>
      {editing && onSet && (
        <View style={styles.segSet}>
          {SKILL_SETTINGS.map((v, i) => {
            const current = v === value;
            return (
              <TouchableOpacity
                key={v}
                style={[styles.segSetItem, i > 0 && styles.segSetItemDivider, current && styles.segSetItemOn]}
                onPress={() => onSet(v)}
                accessibilityRole="button"
                accessibilityState={{ selected: current }}
                accessibilityLabel={`Set ${SKILL_NAMES[skill]} to ${v}%`}
              >
                <Text style={[styles.segSetText, current && styles.segSetTextOn]}>{`${v}%`}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

function ResultIcon({ entry, typeId, onPreview }: { entry: WordEntry; typeId?: string; onPreview?: (typeId: string) => void }) {
  if (!typeId) return <View style={styles.cell}><View style={styles.dash} /></View>;
  const result = entry.quizTypes?.[typeId];
  const possible = availableTypes(entry).some((t) => t.id === typeId);
  const icon = !result
    ? <Ionicons name="ellipse-outline" size={20} color={Colors.textMuted} />
    : result.correct
      ? <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
      : <Ionicons name="close-circle" size={20} color={Colors.danger} />;
  const label = !result ? 'not asked yet' : result.correct ? 'right' : 'wrong';
  return (
    <TouchableOpacity
      style={[styles.cell, !possible && styles.faded]}
      onPress={onPreview && possible ? () => onPreview(typeId) : undefined}
      disabled={!onPreview || !possible}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${typeId}: ${label}${possible ? ', tap to preview' : ', not possible for this word'}`}
    >
      {icon}
    </TouchableOpacity>
  );
}

/**
 * On a saved word's page: its score, each skill's points, and the quiz types it was asked, with Easy
 * and Hard columns. Tapping a result previews that type for the word, without counting the answer.
 */
export default function WordSkills({ entry, onPreview, onSetSkill }: { entry: WordEntry; onPreview?: (typeId: string) => void; onSetSkill?: (skill: Skill, value: SkillSetting) => void }) {
  const [open, setOpen] = useState(false);
  // The skill whose 0 / 50 / 100% buttons are showing, after tapping its row
  const [editing, setEditing] = useState<Skill | null>(null);
  const score = wordScore(entry);
  const typeIds = SKILL_TYPE_ROWS.flatMap((r) => [r.easy, r.hard]).filter((id): id is string => !!id);
  const right = typeIds.filter((id) => entry.quizTypes?.[id]?.correct).length;
  const refreshAt = entry.refresh?.next;

  return (
    <View style={styles.container}>
      <View style={styles.top}>
        <View style={styles.skills}>
          {SKILLS.map((skill) => (
            <SkillRow
              key={skill}
              entry={entry}
              skill={skill}
              editing={editing === skill}
              onEdit={onSetSkill ? () => setEditing((e) => (e === skill ? null : skill)) : undefined}
              onSet={onSetSkill ? (v) => { onSetSkill(skill, v); setEditing(null); } : undefined}
            />
          ))}
          {onSetSkill && !editing && <Text style={styles.setHint}>Tap a skill to set it</Text>}
        </View>
        <ScoreRing score={score} />
      </View>
      {score >= 100 && refreshAt ? (
        <Text style={styles.refresh}>{`Refresh quiz on ${new Date(refreshAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}</Text>
      ) : null}
      <TouchableOpacity style={styles.typesHeader} onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Text style={styles.typesTitle}>Quiz types</Text>
        <Text style={styles.typesCount}>{`${right} of ${typeIds.length} right`}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.textSecondary} style={styles.chevron} />
      </TouchableOpacity>
      {open && (
        <View>
          <View style={styles.typeRow}>
            <View style={styles.typeName} />
            <View style={styles.typeSkills} />
            <Text style={[styles.cell, styles.colHead, { color: Colors.success }]}>Easy</Text>
            <Text style={[styles.cell, styles.colHead, { color: Colors.danger }]}>Hard</Text>
          </View>
          {SKILL_TYPE_ROWS.map((row) => (
            <View key={row.name} style={[styles.typeRow, styles.typeRowLine]}>
              <Text style={styles.typeName} numberOfLines={2}>{row.name}</Text>
              <View style={styles.typeSkills}>
                {row.skills.map((s) => <Ionicons key={s} name={SKILL_ICONS[s] as any} size={14} color={Colors.textSecondary} />)}
              </View>
              <ResultIcon entry={entry} typeId={row.easy} onPreview={onPreview} />
              <ResultIcon entry={entry} typeId={row.hard} onPreview={onPreview} />
            </View>
          ))}
          <Text style={styles.footnote}>Tap a result to preview that quiz with this word; the answer isn't saved. A dash means the type has no Easy or Hard version.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: Colors.surface, borderRadius: 12, padding: 12, gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skills: { flex: 1, gap: 8 },
  skillRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skillName: { width: 70, fontSize: 13, color: Colors.text },
  noteRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  skillNote: { flexShrink: 1, fontSize: 12, color: Colors.textMuted },
  skillValue: { width: 26, fontSize: 12, color: Colors.textSecondary, textAlign: 'right' },
  bar: { flex: 1, flexDirection: 'row', gap: 3 },
  half: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryLight, borderRadius: 3 },
  faded: { opacity: 0.45 },
  segSet: { flexDirection: 'row', alignSelf: 'center', marginTop: 6, borderWidth: 1, borderColor: Colors.primary, borderRadius: 9, overflow: 'hidden' },
  segSetItem: { minWidth: 64, paddingVertical: 6, alignItems: 'center', justifyContent: 'center' },
  segSetItemDivider: { borderLeftWidth: 1, borderLeftColor: Colors.primary },
  segSetItemOn: { backgroundColor: Colors.primary },
  segSetText: { fontSize: 12, fontWeight: '600', color: Colors.primaryLight },
  segSetTextOn: { color: Colors.white },
  setHint: { fontSize: 11, color: Colors.textMuted },
  refresh: { fontSize: 12, color: Colors.textSecondary },
  typesHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6 },
  typesTitle: { fontSize: 13, fontWeight: '600', color: Colors.text },
  typesCount: { fontSize: 12, color: Colors.textSecondary },
  chevron: { marginLeft: 'auto' },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 },
  typeRowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  typeName: { flex: 1, fontSize: 13, color: Colors.text },
  typeSkills: { width: 38, flexDirection: 'row', gap: 3 },
  cell: { width: 44, alignItems: 'center', justifyContent: 'center', textAlign: 'center' },
  colHead: { fontSize: 11.5, fontWeight: '700' },
  dash: { width: 12, height: 2, borderRadius: 1, backgroundColor: Colors.textMuted },
  footnote: { fontSize: 11.5, color: Colors.textMuted, paddingTop: 6 },
});
