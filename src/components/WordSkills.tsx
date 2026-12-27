import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import type { WordEntry } from '../types';
import {
  availableTypes,
  meaningScores,
  senseWord,
  isTicked, skillType,
  targetMeaning,
  UNLOCK_MEANING,
  scoreLevel,
  SKILL_ICONS,
  SKILL_NAMES,
  SKILL_TYPE_ROWS,
  SKILL_SETTINGS,
  SKILLS,
  skillState,
  wordScore,
  type PickedChange,
  type Skill,
  type SkillState,
  type SkillWord,
  type SkillSetting,
} from '../utils/skills';
import { wordMeanings } from '../utils/wordMeanings';
import { Text } from './Text';
import { ScoreBar } from './WordQuiz';

/** A skill's bar in two halves: easy types fill the first, hard ones either */
function SkillRow({ state, skill, editing, onEdit, onSet, rowRef, barRef }: { rowRef?: React.RefObject<View | null>; barRef?: React.RefObject<View | null>; state: SkillState; skill: Skill; editing: boolean; onEdit?: () => void; onSet?: (value: SkillSetting) => void }) {
  const { counted, locked, points: value } = state;
  // A locked skill still shows what it carried over from the old levels
  const note = !counted ? (skill === 'speaking' ? 'Off' : 'No audio') : locked && !value ? `Meaning ${UNLOCK_MEANING[skill]}% to unlock` : null;
  const row = (
    <View style={[styles.skillRow, !counted && styles.faded]}>
      <View ref={rowRef} collapsable={rowRef ? false : undefined} style={styles.skillHead}>
        <Ionicons name={SKILL_ICONS[skill] as any} size={18} color={Colors.primaryLight} />
        <Text style={styles.skillName}>{note ? SKILL_NAMES[skill] : `${SKILL_NAMES[skill]} ${value}%`}</Text>
      </View>
      {note ? (
        <View style={styles.noteRow}>
          {locked && <Ionicons name="lock-closed" size={12} color={Colors.textMuted} />}
          <Text style={styles.skillNote} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{note}</Text>
        </View>
      ) : (
        <View ref={barRef} collapsable={barRef ? false : undefined} style={styles.bar}>
          <View style={styles.half}>
            <View style={[styles.fill, { width: `${Math.min(100, value * 2)}%` }]} />
          </View>
          <View style={styles.half}>
            <View style={[styles.fill, { width: `${Math.max(0, value * 2 - 100)}%` }]} />
          </View>
        </View>
      )}
      {!note && locked && (
        <View accessibilityLabel={`Unlocks when Meaning is ${UNLOCK_MEANING[skill]}`}>
          <Ionicons name="lock-closed" size={12} color={Colors.textMuted} />
        </View>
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
          {SKILL_SETTINGS.map((v) => {
            const current = v === state.same;
            return (
              <TouchableOpacity
                key={v}
                style={[styles.segSetItem, current && styles.segSetItemOn]}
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

/** The word's score under its skill bars, where a ring used to be (LYR-558). Tapping it sets all the skills */
function TotalRow({ score, onPress, headRef, barRef }: { score: number; onPress?: () => void; headRef?: React.RefObject<View | null>; barRef?: React.RefObject<View | null> }) {
  const row = (
    <View style={styles.skillRow}>
      <View ref={headRef} collapsable={headRef ? false : undefined} style={styles.skillHead}>
        <Ionicons name="stats-chart-outline" size={18} color={Colors.textSecondary} />
        <Text style={[styles.skillName, styles.totalName]}>{`Total ${score}%`}</Text>
      </View>
      <View ref={barRef} collapsable={barRef ? false : undefined} style={styles.totalBar}>
        <ScoreBar from={score} to={score} />
      </View>
    </View>
  );
  return (
    <View style={styles.total}>
      {onPress ? (
        <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={`Total ${score}%. Tap to set all skills`}>
          {row}
        </TouchableOpacity>
      ) : <View accessible accessibilityLabel={`Total ${score}%`}>{row}</View>}
    </View>
  );
}

/** The 0 / 50 / 100% buttons a tapped row shows */
function SetButtons({ value, label, onSet, alignEnd }: { value: number; label: string; onSet: (value: SkillSetting) => void; alignEnd?: boolean }) {
  return (
    <View style={[styles.segSet, alignEnd && styles.segSetEnd]}>
      {SKILL_SETTINGS.map((v) => {
        const current = v === value;
        return (
          <TouchableOpacity
            key={v}
            style={[styles.segSetItem, current && styles.segSetItemOn]}
            onPress={() => onSet(v)}
            accessibilityRole="button"
            accessibilityState={{ selected: current }}
            accessibilityLabel={`Set ${label} to ${v}%`}
          >
            <Text style={[styles.segSetText, current && styles.segSetTextOn]}>{`${v}%`}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** One meaning's Meaning bar under the Meaning row (LYR-80), in its level's color */
function SenseRow({ text, points, editing, onEdit, onSet }: { text: string; points: number; editing: boolean; onEdit?: () => void; onSet?: (value: SkillSetting) => void }) {
  const color = getMasteryLevelColor(scoreLevel(points));
  const row = (
    <View style={[styles.skillRow, styles.senseRow]}>
      <View style={styles.senseElbow} />
      <Text style={styles.senseName}>{`${text} ${points}%`}</Text>
      <View style={styles.bar}>
        <View style={styles.half}>
          <View style={[styles.fill, { width: `${Math.min(100, points * 2)}%`, backgroundColor: color }]} />
        </View>
        <View style={styles.half}>
          <View style={[styles.fill, { width: `${Math.max(0, points * 2 - 100)}%`, backgroundColor: color }]} />
        </View>
      </View>
    </View>
  );
  if (!onEdit) return <View accessible accessibilityLabel={`Meaning “${text}” ${points} points`}>{row}</View>;
  return (
    <View>
      <TouchableOpacity onPress={onEdit} accessibilityRole="button" accessibilityLabel={`Meaning “${text}” ${points} points. Tap to set it`}>
        {row}
      </TouchableOpacity>
      {editing && onSet && <SetButtons value={points} label={`“${text}”`} onSet={onSet} />}
    </View>
  );
}

function ResultIcon({ entry, typeId, onPreview }: { entry: WordEntry; typeId?: string; onPreview?: (typeId: string) => void }) {
  if (!typeId) return <View style={styles.cell}><View style={styles.dash} /></View>;
  const result = entry.quizTypes?.[typeId];
  const ticked = isTicked(typeId, result);
  const possible = availableTypes(entry).some((t) => t.id === typeId);
  // A hinted right answer that kept part of the points (LYR-201) shows half done
  const partial = !!result && !result.correct && (result.points ?? 0) > 0;
  const icon = !result
    ? <Ionicons name="ellipse-outline" size={20} color={Colors.textMuted} />
    : ticked
      ? <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
      : partial
        ? <Ionicons name="contrast" size={20} color={Colors.warning} />
        : <Ionicons name="close-circle" size={20} color={Colors.danger} />;
  const label = !result ? 'not asked yet' : ticked ? 'right' : partial ? `right with hints, ${result.points} of 25 points` : 'wrong';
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
 * A saved word's skill bars (and one per meaning) and its Total; tapping a bar sets it. Shared by Word Details and the word card.
 * `bare` (the word sheet, LYR-224) leaves out the "Tap a skill to set it" hint. Total stays there too, to set all skills (LYR-315).
 * `showAll` keeps the all skills buttons showing without a tap on Total (under the meaning guess, LYR-508).
 */
export function WordSkillBars({ entry, onSetSkill, onSetAll, bare = false, showAll = false, meaningRef, barRef, totalRef, totalBarRef }: { /** The meaning guess reads where the Meaning and Total rows and their bars are (LYR-537) */ meaningRef?: React.RefObject<View | null>; barRef?: React.RefObject<View | null>; totalRef?: React.RefObject<View | null>; totalBarRef?: React.RefObject<View | null>; entry: WordEntry; onSetSkill?: (skill: Skill, value: SkillSetting, meaning?: string) => void; onSetAll?: (value: SkillSetting) => void; bare?: boolean; showAll?: boolean }) {
  // The skill (or a meaning's key, or 'all' for Total) whose 0 / 50 / 100% buttons are showing, after tapping its row
  const [editing, setEditing] = useState<string | null>(null);
  const score = wordScore(entry);
  // A word with several meanings: a Meaning bar for each, under the Meaning row (LYR-80)
  const senses = meaningScores(entry);
  const texts = new Map(wordMeanings(entry.contexts ?? []).saved.map((m) => [m.key, m.text]));
  // The value every counted skill is at, lit up in Total's buttons (-1 when they differ)
  const states = SKILLS.map((s) => skillState([entry], s));
  const allAt = sharedValue(states);
  return (
    <View style={styles.all}>
      <View style={styles.skills}>
        {SKILLS.map((skill, i) => (
          <React.Fragment key={skill}>
            <SkillRow
              rowRef={skill === 'meaning' ? meaningRef : undefined}
              barRef={skill === 'meaning' ? barRef : undefined}
              state={states[i]}
              skill={skill}
              editing={editing === skill}
              onEdit={onSetSkill ? () => setEditing((e) => (e === skill ? null : skill)) : undefined}
              onSet={onSetSkill ? (v) => { onSetSkill(skill, v); setEditing(null); } : undefined}
            />
            {skill === 'meaning' &&
              senses.map(({ key, points }) => (
                <SenseRow
                  key={key}
                  text={texts.get(key) ?? key}
                  points={points}
                  editing={editing === `sense:${key}`}
                  onEdit={onSetSkill ? () => setEditing((e) => (e === `sense:${key}` ? null : `sense:${key}`)) : undefined}
                  onSet={onSetSkill ? (v) => { onSetSkill('meaning', v, key); setEditing(null); } : undefined}
                />
              ))}
          </React.Fragment>
        ))}
      </View>
      <TotalRow score={score} headRef={totalRef} barRef={totalBarRef} onPress={onSetAll ? () => setEditing((e) => (e === 'all' ? null : 'all')) : undefined} />
      {onSetSkill && !editing && !bare && <Text style={styles.setHint}>{senses.length ? 'Tap a skill, a meaning or Total to set it' : 'Tap a skill or Total to set it'}</Text>}
      {(showAll || editing === 'all') && onSetAll && (
        <SetButtons value={allAt} label="all skills" alignEnd onSet={(v) => { onSetAll(v); setEditing(null); }} />
      )}
    </View>
  );
}

/** The value every counted skill is at, lit up in Total's buttons (-1 when they differ) */
const sharedValue = (states: SkillState[]) => {
  const same = states.filter((s) => s.counted).map((s) => s.same);
  return same.every((v) => v === same[0]) ? same[0] : -1;
};

/**
 * Pick mode's "Set to" (LYR-317): the same skill bars and Total, averaged over the picked words.
 * Tapping a bar sets that skill on all of them, tapping Total sets every skill.
 */
export function PickedSkillBars({ words, onSet }: { words: SkillWord[]; onSet: (change: PickedChange) => void }) {
  const [editing, setEditing] = useState<Skill | 'all' | null>(null);
  const states = SKILLS.map((s) => skillState(words, s));
  const score = words.length ? Math.round(words.reduce((sum, w) => sum + wordScore(w), 0) / words.length) : 0;
  return (
    <View style={styles.all}>
      <View style={styles.skills}>
        {SKILLS.map((skill, i) => (
          <SkillRow
            key={skill}
            state={states[i]}
            skill={skill}
            editing={editing === skill}
            onEdit={() => setEditing((e) => (e === skill ? null : skill))}
            onSet={(value) => onSet({ skill, value })}
          />
        ))}
      </View>
      <TotalRow score={score} onPress={() => setEditing((e) => (e === 'all' ? null : 'all'))} />
      {editing === 'all' && <SetButtons value={sharedValue(states)} label="all skills" alignEnd onSet={(value) => onSet({ value })} />}
    </View>
  );
}

/**
 * On a saved word's page: its score, each skill's points, and the quiz types it was asked, with Easy
 * and Hard columns. Tapping a result previews that type for the word, without counting the answer.
 */
export default function WordSkills({ entry, onPreview, onSetSkill, onSetAll }: { entry: WordEntry; onPreview?: (typeId: string) => void; onSetSkill?: (skill: Skill, value: SkillSetting, meaning?: string) => void; onSetAll?: (value: SkillSetting) => void }) {
  const [open, setOpen] = useState(false);
  const score = wordScore(entry);
  const senses = meaningScores(entry);
  const texts = new Map(wordMeanings(entry.contexts ?? []).saved.map((m) => [m.key, m.text]));
  // The meaning the Quiz types table shows Meaning's results for
  const [shownSense, setShownSense] = useState<string | undefined>(() => targetMeaning(entry));
  const tableSense = shownSense && senses.some((s) => s.key === shownSense) ? shownSense : senses[0]?.key;
  const resultsFor = (typeId?: string): WordEntry =>
    tableSense && skillType(typeId)?.skills[0] === 'meaning' ? { ...entry, ...senseWord(entry, tableSense), id: entry.id, word: entry.word } as WordEntry : entry;
  const typeIds = SKILL_TYPE_ROWS.flatMap((r) => [r.easy, r.hard]).filter((id): id is string => !!id);
  const right = typeIds.filter((id) => isTicked(id, resultsFor(id).quizTypes?.[id])).length;
  const refreshAt = entry.refresh?.next;

  return (
    <View style={styles.container}>
      <WordSkillBars entry={entry} onSetSkill={onSetSkill} onSetAll={onSetAll} />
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
          {senses.length > 0 && (
            <View style={styles.senseSwitchRow}>
              <Text style={styles.senseSwitchLabel}>Meaning results for</Text>
              <View style={styles.senseSwitch}>
                {senses.map(({ key }) => {
                  const on = key === tableSense;
                  return (
                    <TouchableOpacity
                      key={key}
                      style={[styles.senseSwitchItem, on && styles.segSetItemOn]}
                      onPress={() => setShownSense(key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`Show Meaning results for “${texts.get(key) ?? key}”`}
                    >
                      <Text style={[styles.segSetText, on && styles.segSetTextOn]} numberOfLines={1}>{texts.get(key) ?? key}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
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
              <ResultIcon entry={resultsFor(row.easy)} typeId={row.easy} onPreview={onPreview} />
              <ResultIcon entry={resultsFor(row.hard)} typeId={row.hard} onPreview={onPreview} />
            </View>
          ))}
          <Text style={styles.footnote}>{`${onPreview ? 'Tap a result to preview that quiz with this word; the answer isn\'t saved. ' : ''}A dash means the type has no Easy or Hard version.`}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: Colors.surface, borderRadius: 12, padding: 12, gap: 8 },
  all: { gap: 2 },
  skills: { gap: 8 },
  skillRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skillHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skillName: { width: 104, fontSize: 13, color: Colors.text },
  noteRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  skillNote: { flexShrink: 1, fontSize: 12, color: Colors.textMuted },
  total: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: Colors.border },
  totalName: { color: Colors.textSecondary },
  totalBar: { flex: 1, flexDirection: 'row' },
  bar: { flex: 1, flexDirection: 'row', gap: 3 },
  half: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryLight, borderRadius: 3 },
  faded: { opacity: 0.45 },
  senseRow: { paddingLeft: 9 },
  senseElbow: { width: 9, height: 10, marginTop: -8, borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderColor: Colors.textMuted, borderBottomLeftRadius: 3 },
  senseName: { width: 104, fontSize: 12, color: Colors.textSecondary },
  senseSwitchRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingBottom: 6 },
  senseSwitchLabel: { fontSize: 12, color: Colors.textSecondary },
  // Shaped like TabSwitch, the one switch look across the app (LYR-183)
  senseSwitch: { flexDirection: 'row', flexShrink: 1, height: 30, padding: 2, borderWidth: 1, borderColor: Colors.border, borderRadius: 15, backgroundColor: Colors.surface },
  senseSwitchItem: { paddingHorizontal: 9, maxWidth: 120, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  segSet: { flexDirection: 'row', alignSelf: 'center', marginTop: 6, height: 30, padding: 2, borderWidth: 1, borderColor: Colors.border, borderRadius: 15, backgroundColor: Colors.surface },
  segSetEnd: { alignSelf: 'flex-end' },
  segSetItem: { minWidth: 64, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  segSetItemOn: { backgroundColor: Colors.primary },
  segSetText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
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
