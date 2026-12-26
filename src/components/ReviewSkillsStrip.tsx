import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import type { WordEntry } from '../types';
import { reviewSkillRows } from '../utils/reviewSkillRows';
import { SKILL_ICONS, SKILL_NAMES, wordScore } from '../utils/skills';
import { CoveredByStage, FULL_ICONS, SkillStage, useCelebrating, useStage } from './Celebration';
import CountUpText from './CountUpText';
import PullDown from './PullDown';
import { Text } from './Text';
import { QuickNote, ScoreBar, signed, StepBar } from './WordQuiz';

const SCORE_NAME_WIDTH = 36;

/** A label that grows out from its icon and fades in as `shown` goes 0 to 1 */
function RevealLabel({ shown, width, children, style }: { shown: { value: number }; width: number; children: string; style: object | object[] }) {
  const anim = useAnimatedStyle(() => ({ width: shown.value * width, opacity: shown.value }));
  return (
    <Animated.View style={[{ overflow: 'hidden' }, anim]}>
      <Text style={[style, { width }]} numberOfLines={1}>{children}</Text>
    </Animated.View>
  );
}

/** The word's meaning, as the book tells it */
const meaningOf = (entry: WordEntry) => entry.contexts?.find((c) => c.definition?.trim())?.definition ?? entry.definitions?.[0]?.text;

type Rows = ReturnType<typeof reviewSkillRows>;

/** A skill's four-step bar, keyed by its change so each answer fills in from where the skill was */
function SkillBar({ rows, before, skill }: { rows: Rows; before: Rows; skill: Rows[number]['skill'] }) {
  const now = rows.find((x) => x.skill === skill)?.points ?? 0;
  const was = before.find((x) => x.skill === skill)?.points ?? now;
  return (
    <View style={styles.bar}>
      <StepBar key={`${was}-${now}`} before={was} after={now} />
    </View>
  );
}

/** The points counting up, or why the skill is off. Narrower while the names are hidden, so the bars reach further right (LYR-206) */
function SkillValue({ row, named, full }: { row: Rows[number]; named: boolean; full: boolean }) {
  const style = [styles.value, !named && styles.valueTight, full && styles.valueFull];
  if (row.note === 'Off' || row.note === 'No audio') return <Text style={style} numberOfLines={1}>{row.note}</Text>;
  return <CountUpText style={style} value={row.points} />;
}

/** A locked skill's line in place of its bar and points: "Unlocked at [Meaning icon] n%" (LYR-206) */
function UnlockLine({ at, below = false }: { at: number; below?: boolean }) {
  return (
    <View style={[styles.unlock, below && styles.unlockBelow]} accessible accessibilityLabel={`Unlocked at Meaning ${at}%`}>
      <Text style={styles.unlockText}>Unlocked at</Text>
      <Ionicons name={SKILL_ICONS.meaning as any} size={12} color={Colors.textSecondary} />
      <Text style={styles.unlockText}>{`${at}%`}</Text>
    </View>
  );
}

/**
 * The reviewed word's four skills at the bottom of a quiz: icon, name, a bar in two halves and the
 * points. The skill names are hidden until the strip is pressed (again to hide them); the skill this quiz trains is bold when they show. The entry is the word as the quiz shows it, so the points and the bars move as soon as it's answered.
 */
export default function ReviewSkillsStrip({ entry, typeId, practice = false, quick }: { entry: WordEntry; typeId?: string; practice?: boolean; /** Said on top when being quick skipped a skill ahead (LYR-285) */ quick?: string }) {
  const rows = reviewSkillRows(entry, typeId);
  // Names are tucked away until the strip is pressed, and slide in and out
  const [named, setNamed] = useState(false);
  const shown = useSharedValue(0);
  const toggle = () => {
    shown.value = withTiming(named ? 0 : 1, { duration: 220, easing: Easing.out(Easing.cubic) });
    setNamed(!named);
  };
  // The score when the quiz showed, where this answer's change starts
  const [rowsBefore] = useState(() => reviewSkillRows(entry, typeId));
  const [scoreBefore] = useState(() => wordScore(entry));
  const score = wordScore(entry);
  // The arrow on the quick answer's line pulls the skills down out of the way, and back up (LYR-392)
  const [pulled, setPulled] = useState(false);
  const [bodyHeight, setBodyHeight] = useState(0);
  const down = pulled && !!quick;
  // A skill this answer took to 100% plays over the panel (LYR-430), then stays solid green in it
  const stage = useStage();
  const now = useCelebrating();
  const celebrated = now.active?.origin === 'answer' && now.active.entryId === entry.id ? now.active : null;
  const played = !celebrated || now.done;
  const playing = celebrated?.skills.length && now.playing && !down ? celebrated : null;
  return (
    <View style={styles.container}>
      {quick ? (
        <QuickNote note={quick} bare={down}>
          <TouchableOpacity onPress={() => setPulled(!down)} hitSlop={12} style={styles.pull} accessibilityRole="button" accessibilityLabel={down ? 'Show the skills' : 'Hide the skills'}>
            <Ionicons name={down ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        </QuickNote>
      ) : null}
      <PullDown down={down}>
      <CoveredByStage skills={playing?.skills ?? null}>
      <Pressable style={[styles.body, !!quick && styles.bodyUnderNote]} onLayout={(e) => setBodyHeight(e.nativeEvent.layout.height)} onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: named }} accessibilityLabel={named ? 'Skills of this word. Press to hide the names' : 'Skills of this word. Press to show the names'}>
      {rows.map((r) => {
        const full = r.points >= 100 && r.note === null && (played || !celebrated!.skills.includes(r.skill));
        return (
        <Animated.View layout={LinearTransition.duration(220)} key={r.skill} style={[styles.cell, r.note === 'Off' || r.note === 'No audio' ? styles.faded : null]}>
          {/* Collapsed: icon, bar and points on one line. Expanded: the name takes that line and the bar drops under it, full width. A locked skill says what unlocks it in place of the bar and points */}
          <View style={styles.cellTop}>
            <View ref={(node) => { if (stage) stage.icons.current[r.skill] = node; }} collapsable={false}>
              <Ionicons name={full ? FULL_ICONS[r.skill] : (SKILL_ICONS[r.skill] as any)} size={16} color={full ? Colors.success : r.active ? Colors.primaryLight : Colors.textMuted} />
            </View>
            {named ? (
              <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={styles.nameBox}>
                <Text style={[styles.name, r.active && styles.nameOn]} numberOfLines={1}>{SKILL_NAMES[r.skill]}</Text>
              </Animated.View>
            ) : r.unlockAt !== null ? (
              <UnlockLine at={r.unlockAt} />
            ) : (
              <SkillBar rows={rows} before={rowsBefore} skill={r.skill} />
            )}
            {r.unlockAt === null && <SkillValue row={r} named={named} full={full} />}
          </View>
          {named && (r.unlockAt !== null ? <UnlockLine at={r.unlockAt} below /> : <SkillBar rows={rows} before={rowsBefore} skill={r.skill} />)}
        </Animated.View>
        );
      })}
      <View style={styles.scoreRow}>
        <Ionicons name="stats-chart-outline" size={16} color={Colors.textSecondary} />
        <RevealLabel shown={shown} width={SCORE_NAME_WIDTH} style={styles.scoreName}>Score</RevealLabel>
        <CountUpText style={styles.scoreName} value={score} suffix="%" />
        <ScoreBar from={scoreBefore} to={score} />
        {!practice && <Text style={styles.scoreChip} numberOfLines={1}>{score !== scoreBefore ? signed(score - scoreBefore, '%') : '+0%'}</Text>}
      </View>
      </Pressable>
      </CoveredByStage>
      </PullDown>
      {playing ? (
        // Only over the skills, not over the quick answer's line above them
        <View style={[styles.stage, { height: bodyHeight + 20 }]} pointerEvents="none">
          <SkillStage key={playing.key} skills={playing.skills} word={entry.word} meaning={meaningOf(entry)} icons={stage!.icons} box={stage!.box} flies={playing.word} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  body: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, columnGap: 14 },
  bodyUnderNote: { paddingTop: 8 },
  // In the note's line without making it taller
  pull: { marginVertical: -2, paddingHorizontal: 2 },
  cell: { flexBasis: '44%', flexGrow: 1, gap: 4 },
  cellTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameBox: { flex: 1 },
  faded: { opacity: 0.55 },
  name: { fontSize: 12, color: Colors.textSecondary },
  nameOn: { color: Colors.text, fontWeight: '700' },
  bar: { flex: 1, flexDirection: 'row', minWidth: 0 },
  value: { fontSize: 12, color: Colors.textSecondary, textAlign: 'right', flexShrink: 0, minWidth: 29 },
  valueFull: { color: Colors.success, fontWeight: '700' },
  // Its bottom and sides are the panel's
  stage: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // Names hidden: 22 still fits "100" and lets the bars reach 7 px further right (LYR-206)
  valueTight: { minWidth: 22 },
  // Wraps rather than cuts off if a screen is ever too narrow; it fits on one line from 320 px wide
  unlock: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 3, minWidth: 0 },
  unlockBelow: { flex: 0 },
  unlockText: { fontSize: 12, lineHeight: 16, color: Colors.textSecondary },
  scoreRow: { flexBasis: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  scoreName: { fontSize: 12, color: Colors.textSecondary, flexShrink: 0 },
  scoreChip: { flexShrink: 0, minWidth: 44, fontSize: 12, fontWeight: '700', textAlign: 'center', color: Colors.textSecondary, backgroundColor: 'rgba(160, 160, 184, 0.12)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
});
