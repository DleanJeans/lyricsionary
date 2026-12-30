import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, View, ViewStyle, TextStyle } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import type { WordEntry } from '../types';
import {
  availableTypes,
  meaningScores,
  senseWord,
  isBelowA1,
  isTicked, skillType,
  targetMeaning,
  UNLOCK_MEANING,
  SKILL_ICONS,
  SKILL_NAMES,
  SKILL_TYPE_ROWS,
  SKILLS,
  skillState,
  wordScore,
  type PickedChange,
  type Skill,
  type SkillState,
  type SkillWord,
  type SkillSetting,
} from '../utils/skills';
import { barTapValue } from '../utils/meaningBars';
import { wordMeanings } from '../utils/wordMeanings';
import { scoreColor } from '../utils/scoreColor';
import { rememberShown, shownBefore, useBarUndos, type Undo } from './barUndo';
import CountUpText from './CountUpText';
import { HalfFill, Unlocked, useFilling } from './SkillFill';
import { Text } from './Text';
import { SplitScoreBar } from './WordQuiz';

/**
 * A bar set by tapping it, as the Meanings tab's are (LYR-424): the left half fills it to 50%, the right half to
 * 100%, and the last filled half again takes it back a step. Without `onSet` it only shows. `value` is what every
 * word or meaning behind the bar is at, -1 when they differ.
 */
function TapBar({ value, label, onSet, barRef, children }: { value: number; label: string; onSet?: (value: SkillSetting) => void; barRef?: React.RefObject<View | null>; children: React.ReactNode }) {
  return (
    <View style={styles.tapBar}>
      <View ref={barRef} collapsable={barRef ? false : undefined} style={styles.barRoom}>{children}</View>
      {onSet && (
        <View style={styles.taps}>
          {([1, 2] as const).map((half) => {
            const to = barTapValue(value, half);
            return <TouchableOpacity key={half} style={styles.tap} onPress={() => onSet(to)} accessibilityRole="button" accessibilityLabel={`Set ${label} to ${to}%`} />;
          })}
        </View>
      )}
    </View>
  );
}

/** A bar's icon and name, which are its Undo button for a moment after a tap */
function Head({ label, undo, style, headRef, children }: { label: string; undo?: Undo; style?: StyleProp<ViewStyle>; headRef?: React.RefObject<View | null>; children: React.ReactNode }) {
  const inner = (
    <View ref={headRef} collapsable={headRef ? false : undefined} style={[styles.skillHead, style]}>
      {children}
    </View>
  );
  if (!undo) return <View style={styles.headBox}>{inner}</View>;
  return (
    <TouchableOpacity style={[styles.headBox, styles.undoBox]} onPress={undo} hitSlop={5} accessibilityRole="button" accessibilityLabel={`Undo ${label}`}>
      {inner}
    </TouchableOpacity>
  );
}

const UndoIcon = () => (
  <View style={styles.icon}>
    <Ionicons name="arrow-undo" size={16} color={Colors.text} />
  </View>
);

/**
 * A bar's name, and its percentage right-aligned in a column of its own (LYR-582). A locked skill has its lock in that
 * column instead (LYR-639), which opens for a moment as it unlocks.
 */
function Name({ name, value, from, lock, style }: { name: string; value: number | null; from?: number; lock?: Lock; style?: StyleProp<TextStyle> }) {
  return (
    <View style={styles.nameBox}>
      <Text style={[styles.skillName, style]}>{name}</Text>
      {lock ? (
        <Animated.View key={lock.open ? 'open' : 'shut'} entering={lock.changed ? ZoomIn.duration(250) : undefined} style={styles.lock}>
          <Ionicons name={lock.open ? 'lock-open' : 'lock-closed'} size={13} color={lock.open ? Colors.success : Colors.textMuted} />
        </Animated.View>
      ) : value !== null ? (
        <CountUpText style={[styles.skillValue, style]} value={value} from={from} suffix="%" delay={0} />
      ) : null}
    </View>
  );
}

type Lock = { open: boolean; changed: boolean };

/** How long an unlocking skill shows its opened lock */
const UNLOCK_MS = 700;

/** Follows a skill locking and unlocking, to animate the change. `was` is how it showed before this mounted */
function useLock(locked: boolean, was: boolean = locked) {
  const [state, setState] = useState({ locked: was, opening: false, changed: false });
  if (state.locked !== locked) setState({ locked, opening: !locked, changed: true });
  useEffect(() => {
    if (!state.opening) return;
    const timer = setTimeout(() => setState((s) => ({ ...s, opening: false })), UNLOCK_MS);
    return () => clearTimeout(timer);
  }, [state.opening]);
  return { opening: !locked && state.opening, changed: state.changed };
}

/** A skill's bar in two halves: easy types fill the first, hard ones either */
function SkillRow({ state, skill, onSet, undo, rowRef, barRef, before }: { rowRef?: React.RefObject<View | null>; barRef?: React.RefObject<View | null>; state: SkillState; skill: Skill; onSet?: (value: SkillSetting) => void; undo?: Undo; before?: { points: number; locked: boolean } }) {
  const { counted, locked, points: value } = state;
  const off = counted ? null : skill === 'speaking' ? 'Off' : 'No audio';
  // A locked skill shows no bar, only what unlocks it, even with points carried over (LYR-639)
  const { opening, changed } = useLock(locked, before?.locked);
  const points = useFilling(value, before?.points);
  const color = scoreColor(value);
  const delay = SKILLS.indexOf(skill) * 100;
  return (
    <View style={[styles.skillRow, !counted && styles.faded]}>
      <Head label={`${SKILL_NAMES[skill]}, ${locked ? 'locked' : `now ${value}%`}`} undo={undo} headRef={rowRef}>
        {undo ? <UndoIcon /> : (
          <View style={styles.icon}>
            <Ionicons name={SKILL_ICONS[skill] as any} size={18} color={Colors.primaryLight} />
          </View>
        )}
        <Name name={SKILL_NAMES[skill]} value={off ? null : value} from={before?.points} lock={locked || opening ? { open: opening, changed } : undefined} />
      </Head>
      {off || locked ? (
        <Animated.View key="note" entering={changed ? FadeIn.duration(250) : undefined} style={styles.noteRow} pointerEvents="none">
          <Text style={styles.skillNote}>{off ?? `Unlocked at Meaning ${UNLOCK_MEANING[skill]}%`}</Text>
        </Animated.View>
      ) : (
        <TapBar value={state.same} label={SKILL_NAMES[skill]} onSet={onSet} barRef={barRef}>
          <Unlocked animate={changed} delay={delay}>
            <View style={styles.bar}>
              {([0, 1] as const).map((half) => (
                <View key={half} style={styles.half}>
                  <HalfFill points={points} half={half} style={[styles.fill, { backgroundColor: color }]} />
                </View>
              ))}
            </View>
          </Unlocked>
        </TapBar>
      )}
    </View>
  );
}

/** The word's score under its skill bars, where a ring used to be (LYR-558). Tapping its bar sets all the skills */
function TotalRow({ score, from, value, onSet, undo, headRef, barRef }: { from?: number; score: number; value: number; onSet?: (value: SkillSetting) => void; undo?: Undo; headRef?: React.RefObject<View | null>; barRef?: React.RefObject<View | null> }) {
  return (
    <View style={styles.total}>
      <View style={styles.skillRow}>
        <Head label={`all skills, Total now ${score}%`} undo={undo} headRef={headRef}>
          {undo ? <UndoIcon /> : (
            <View style={styles.icon}>
              <Ionicons name="stats-chart-outline" size={18} color={Colors.textSecondary} />
            </View>
          )}
          <Name name="Total" value={score} from={from} style={styles.totalName} />
        </Head>
        <TapBar value={value} label="all skills" onSet={onSet} barRef={barRef}>
          <View style={styles.totalBar}>
            <SplitScoreBar score={score} from={from} />
          </View>
        </TapBar>
      </View>
    </View>
  );
}

/** One meaning's Meaning bar under the Meaning row (LYR-80), in its level's color */
function SenseRow({ text, points, from, onSet, undo }: { from?: number; text: string; points: number; onSet?: (value: SkillSetting) => void; undo?: Undo }) {
  const color = scoreColor(points);
  const filled = useFilling(points, from);
  return (
    <View style={styles.skillRow} accessible={!onSet} accessibilityLabel={onSet ? undefined : `Meaning “${text}” ${points} points`}>
      <Head label={`Meaning of “${text}”, now ${points}%`} undo={undo} style={styles.senseRow}>
        {undo ? <Ionicons name="arrow-undo" size={14} color={Colors.text} /> : <View style={styles.senseElbow} />}
        <Name name={text} value={points} from={from} style={styles.senseName} />
      </Head>
      <TapBar value={points} label={`Meaning of “${text}”`} onSet={onSet}>
        <View style={styles.bar}>
          {([0, 1] as const).map((half) => (
            <View key={half} style={styles.half}>
              <HalfFill points={filled} half={half} style={[styles.fill, { backgroundColor: color }]} />
            </View>
          ))}
        </View>
      </TapBar>
    </View>
  );
}

/** What the bars' halves stand for, above them */
function Scale() {
  return (
    <View style={[styles.skillRow, styles.scale]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={styles.headBox}>
        <View style={styles.scaleHead} />
      </View>
      <View style={styles.scaleBar}>
        <Text style={styles.scaleText}>50%</Text>
        <Text style={styles.scaleText}>100%</Text>
      </View>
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
 * A saved word's skill bars (and one per meaning) and its Total; tapping a half of a bar sets it, and Undo shows for
 * a moment. Shared by Word Details, the word card and the meaning guess.
 */
export function WordSkillBars({ entry, onSetSkill, onSetAll, meaningRef, barRef, totalRef, totalBarRef }: { /** The meaning guess reads where the Meaning and Total rows and their bars are (LYR-537) */ meaningRef?: React.RefObject<View | null>; barRef?: React.RefObject<View | null>; totalRef?: React.RefObject<View | null>; totalBarRef?: React.RefObject<View | null>; entry: WordEntry; /** Both give back what undoes them */ onSetSkill?: (skill: Skill, value: SkillSetting, meaning?: string) => unknown; onSetAll?: (value: SkillSetting) => unknown }) {
  // By the word, not its id: a new word's bars stay through its save
  const scope = `skills ${entry.language} ${entry.word.toLowerCase()}`;
  const undos = useBarUndos(scope);
  const score = wordScore(entry);
  // A word with several meanings: a Meaning bar for each, under the Meaning row (LYR-80)
  const senses = meaningScores(entry);
  const texts = new Map(wordMeanings(entry.contexts ?? []).saved.map((m) => [m.key, m.text]));
  const states = SKILLS.map((s) => skillState([entry], s));
  // Saving a new word swaps its card for the saved word's, whose bars run on from what was tapped (LYR-639)
  const before = useMemo(() => shownBefore(scope), [scope]);
  const set = (row: string, run: () => unknown) => {
    rememberShown(scope, { skills: states, senses: Object.fromEntries(senses.map((s) => [s.key, s.points])), score });
    void undos.set(row, run);
  };
  return (
    // By the word, so another word's bars don't run on from this one's
    <View key={scope}>
      {onSetSkill && <Scale />}
      {SKILLS.map((skill, i) => (
        <React.Fragment key={skill}>
          <SkillRow
            rowRef={skill === 'meaning' ? meaningRef : undefined}
            barRef={skill === 'meaning' ? barRef : undefined}
            state={states[i]}
            before={before?.skills[i]}
            skill={skill}
            undo={undos.undo(skill)}
            onSet={onSetSkill ? (v) => set(skill, () => onSetSkill(skill, v)) : undefined}
          />
          {skill === 'meaning' &&
            senses.map(({ key, points }) => (
              <SenseRow
                key={key}
                text={texts.get(key) ?? key}
                points={points}
                from={before?.senses[key]}
                undo={undos.undo(`sense:${key}`)}
                onSet={onSetSkill ? (v) => set(`sense:${key}`, () => onSetSkill('meaning', v, key)) : undefined}
              />
            ))}
        </React.Fragment>
      ))}
      <TotalRow score={score} from={before?.score} value={sharedValue(states)} undo={undos.undo('all')} headRef={totalRef} barRef={totalBarRef} onSet={onSetAll ? (v) => set('all', () => onSetAll(v)) : undefined} />
    </View>
  );
}

/** The value every counted skill is at (-1 when they differ), which a tap on Total's bar steps back from */
const sharedValue = (states: SkillState[]) => {
  const same = states.filter((s) => s.counted).map((s) => s.same);
  return same.every((v) => v === same[0]) ? same[0] : -1;
};

/**
 * Pick mode's "Set to" (LYR-317): the same skill bars and Total, averaged over the picked words.
 * Tapping a bar sets that skill on all of them, tapping Total's sets every skill. Its Undo is on the toast.
 */
export function PickedSkillBars({ words, onSet }: { words: SkillWord[]; onSet: (change: PickedChange) => void }) {
  const states = SKILLS.map((s) => skillState(words, s));
  const score = words.length ? Math.round(words.reduce((sum, w) => sum + wordScore(w), 0) / words.length) : 0;
  return (
    <View>
      <Scale />
      {SKILLS.map((skill, i) => (
        <SkillRow key={skill} state={states[i]} skill={skill} onSet={(value) => onSet({ skill, value })} />
      ))}
      <TotalRow score={score} value={sharedValue(states)} onSet={(value) => onSet({ value })} />
    </View>
  );
}

/**
 * On a saved word's page: its score, each skill's points, and the quiz types it was asked, with Easy
 * and Hard columns. Tapping a result previews that type for the word, without counting the answer.
 */
export default function WordSkills({ entry, onPreview, onSetSkill, onSetAll }: { entry: WordEntry; onPreview?: (typeId: string) => void; onSetSkill?: (skill: Skill, value: SkillSetting, meaning?: string) => unknown; onSetAll?: (value: SkillSetting) => unknown }) {
  const [open, setOpen] = useState(false);
  const score = wordScore(entry);
  const senses = meaningScores(entry);
  const texts = new Map(wordMeanings(entry.contexts ?? []).saved.map((m) => [m.key, m.text]));
  // The meaning the Quiz types table shows Meaning's results for
  const [shownSense, setShownSense] = useState<string | undefined>(() => targetMeaning(entry));
  const tableSense = shownSense && senses.some((s) => s.key === shownSense) ? shownSense : senses[0]?.key;
  const resultsFor = (typeId?: string): WordEntry =>
    tableSense && skillType(typeId)?.skills[0] === 'meaning' ? { ...entry, ...senseWord(entry, tableSense), id: entry.id, word: entry.word } as WordEntry : entry;
  // Pick the word is asked below A1 only, so elsewhere it's a row just for a word that was asked it
  const rows = SKILL_TYPE_ROWS.filter((r) => r.easy !== 'word-pick' || isBelowA1(entry.language) || !!resultsFor(r.easy).quizTypes?.[r.easy]);
  const typeIds = rows.flatMap((r) => [r.easy, r.hard]).filter((id): id is string => !!id);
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
          {rows.map((row) => (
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
  skillRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Bordered all the time, so turning into Undo moves nothing
  headBox: { borderWidth: 1, borderColor: 'transparent', borderRadius: 8 },
  undoBox: { borderColor: Colors.primary, backgroundColor: Colors.surfaceLight },
  skillHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  icon: { width: 18, alignItems: 'center' },
  nameBox: { width: 112, flexDirection: 'row', alignItems: 'center', gap: 4 },
  skillName: { flex: 1, fontSize: 13, color: Colors.text },
  skillValue: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minWidth: 38, textAlign: 'right', fontSize: 13, color: Colors.text, fontVariant: ['tabular-nums'] },
  // As tall as a bar's row, so nothing moves as a skill unlocks
  noteRow: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 36 },
  skillNote: { flexShrink: 1, fontSize: 11, color: Colors.textMuted },
  lock: { minWidth: 38, alignItems: 'flex-end' },
  total: { marginTop: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: Colors.border },
  totalName: { color: Colors.textSecondary },
  totalBar: { flexDirection: 'row' },
  tapBar: { flex: 1, alignSelf: 'stretch', minHeight: 36 },
  barRoom: { flex: 1, justifyContent: 'center', gap: 3 },
  // Over the bar, taller than it, so a thumb finds a half
  taps: { ...StyleSheet.absoluteFillObject, flexDirection: 'row' },
  tap: { flex: 1 },
  bar: { flexDirection: 'row', gap: 3 },
  half: { flex: 1, height: 8, borderRadius: 4, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryLight, borderRadius: 4 },
  scale: { marginBottom: -4 },
  scaleHead: { width: 138 },
  scaleBar: { flex: 1, flexDirection: 'row', gap: 3 },
  scaleText: { flex: 1, textAlign: 'right', fontSize: 10, color: Colors.textMuted },
  faded: { opacity: 0.45 },
  senseRow: { paddingLeft: 9 },
  senseElbow: { width: 9, height: 10, marginTop: -8, borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderColor: Colors.textMuted, borderBottomLeftRadius: 3 },
  senseName: { fontSize: 12, color: Colors.textSecondary },
  senseSwitchRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingBottom: 6 },
  senseSwitchLabel: { fontSize: 12, color: Colors.textSecondary },
  // Shaped like TabSwitch, the one switch look across the app (LYR-183)
  senseSwitch: { flexDirection: 'row', flexShrink: 1, height: 30, padding: 2, borderWidth: 1, borderColor: Colors.border, borderRadius: 15, backgroundColor: Colors.surface },
  senseSwitchItem: { paddingHorizontal: 9, maxWidth: 120, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  segSetItemOn: { backgroundColor: Colors.primary },
  segSetText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  segSetTextOn: { color: Colors.white },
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
