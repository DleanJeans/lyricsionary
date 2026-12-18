import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import type { WordEntry } from '../types';
import { reviewSkillRows } from '../utils/reviewSkillRows';
import { SKILL_ICONS, SKILL_NAMES, wordScore } from '../utils/skills';
import CountUpText from './CountUpText';
import { Text } from './Text';
import { ScoreBar, signed, StepBar } from './WordQuiz';

const NAME_WIDTH = 62;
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

/**
 * The reviewed word's four skills at the bottom of a quiz: icon, name, a bar in two halves and the
 * points. The skill names are hidden until the strip is pressed (again to hide them); the skill this quiz trains is bold when they show. The entry is the word as the quiz shows it, so the points and the bars move as soon as it's answered.
 */
export default function ReviewSkillsStrip({ entry, typeId, practice = false }: { entry: WordEntry; typeId?: string; practice?: boolean }) {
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
  return (
    <Pressable style={styles.container} onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: named }} accessibilityLabel={named ? 'Skills of this word. Press to hide the names' : 'Skills of this word. Press to show the names'}>
      {rows.map((r) => (
        <Animated.View layout={LinearTransition.duration(220)} key={r.skill} style={[styles.cell, named && styles.cellFull, r.note === 'Off' || r.note === 'No audio' ? styles.faded : null]}>
          <Ionicons name={SKILL_ICONS[r.skill] as any} size={16} color={r.active ? Colors.primaryLight : Colors.textMuted} />
          <RevealLabel shown={shown} width={NAME_WIDTH} style={[styles.name, r.active && styles.nameOn]}>{SKILL_NAMES[r.skill]}</RevealLabel>
          {/* Every skill keeps its bar; a locked, off or audio-less one has it empty with its reason where the points go */}
          <View style={styles.bar}>
            <StepBar key={`${rowsBefore.find((b) => b.skill === r.skill)?.points}-${r.points}`} before={rowsBefore.find((b) => b.skill === r.skill)?.points ?? r.points} after={r.points} />
          </View>
          {r.note === 'Off' || r.note === 'No audio' ? (
            <Text style={styles.value} numberOfLines={1}>{r.note}</Text>
          ) : r.locked && !r.points ? (
            <View style={styles.value} accessibilityLabel={`Unlocks when Meaning is ${r.note}`}>
              <Ionicons name="lock-closed" size={12} color={Colors.textMuted} style={{ alignSelf: 'flex-end' }} />
            </View>
          ) : (
            <CountUpText style={styles.value} value={r.points} />
          )}
        </Animated.View>
      ))}
      <View style={styles.scoreRow}>
        <Ionicons name="stats-chart-outline" size={16} color={Colors.textSecondary} />
        <RevealLabel shown={shown} width={SCORE_NAME_WIDTH} style={styles.scoreName}>Score</RevealLabel>
        <CountUpText style={styles.scoreName} value={score} suffix="%" />
        <ScoreBar from={scoreBefore} to={score} />
        {!practice && <Text style={styles.scoreChip} numberOfLines={1}>{score !== scoreBefore ? signed(score - scoreBefore, '%') : '+0%'}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, rowGap: 8, columnGap: 14 },
  cell: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  // With the names showing, one skill a row so the bars keep their length
  cellFull: { flexBasis: '100%' },
  faded: { opacity: 0.55 },
  name: { width: NAME_WIDTH, fontSize: 12, color: Colors.textSecondary },
  nameOn: { color: Colors.text, fontWeight: '700' },
  bar: { flex: 1, flexDirection: 'row' },
  value: { fontSize: 12, color: Colors.textSecondary, textAlign: 'right', flexShrink: 0, minWidth: 29 },
  scoreRow: { flexBasis: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  scoreName: { fontSize: 12, color: Colors.textSecondary, flexShrink: 0 },
  scoreChip: { flexShrink: 0, minWidth: 44, fontSize: 12, fontWeight: '700', textAlign: 'center', color: Colors.textSecondary, backgroundColor: 'rgba(160, 160, 184, 0.12)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
});
