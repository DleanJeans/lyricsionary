import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, Radius } from '../constants/theme';
import { gradientStyle } from '../utils/gradientStyle';
import { goalRoundText, nameOfLanguage, type GoalMet, type GoalRound, type LanguageGoal } from '../utils/reviewGoal';
import { LEVEL_ICON, LEVEL_INDENT } from './CefrLevel';
import { Text } from './Text';

const FLAME_GRADIENT = gradientStyle(Platform.OS, `linear-gradient(90deg, #E17055, ${Colors.warning})`);

/**
 * In a language's row of Review setup (LYR-370): today's words toward its goal, and its streak, laid out as the level
 * row over it (LYR-680): the flame in the icon column, then the bar, the streak's days and today's count
 */
export const GOAL_LINE_HEIGHT = 16;

export function GoalLine({ goal }: { goal: LanguageGoal | undefined }) {
  // Its place is kept while the goals are worked out, so the rows don't jump
  if (!goal) return <View style={styles.line} />;
  return (
    <View
      style={styles.line}
      accessible
      accessibilityLabel={`${goal.met ? "Today's goal met" : `${goal.today} of ${goal.goal} words today`}${goal.days ? `, ${goal.days}-day streak` : ''}`}
    >
      <View style={styles.flame}>
        {goal.days > 0 && <Ionicons name={goal.met ? 'flame' : 'flame-outline'} size={14} color={goal.met ? Colors.warning : Colors.textSecondary} />}
      </View>
      <View style={styles.goal}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(1, goal.today / goal.goal) * 100}%` }, goal.met ? FLAME_GRADIENT : { backgroundColor: Colors.primary }]} />
        </View>
        {goal.days > 0 && <Text style={[styles.lineText, styles.days, goal.met && { color: Colors.text }]}>{goal.days}</Text>}
        {goal.met ? (
          <View style={styles.met}>
            <Ionicons name="checkmark-circle" size={13} color={Colors.success} />
            <Text style={[styles.lineText, { color: Colors.success }]}>Goal met</Text>
          </View>
        ) : (
          <Text style={styles.lineText}>{`${goal.today} of ${goal.goal} today`}</Text>
        )}
      </View>
    </View>
  );
}

/** Starts a review of just the words left of today's goals; beside Start review it's half as wide, so its title is short */
export function GoalButton({ round, beside, busy, disabled, onPress }: { round: GoalRound; beside: boolean; busy: boolean; disabled: boolean; onPress: () => void }) {
  const { title, detail } = goalRoundText(round, beside);
  return (
    <TouchableOpacity
      style={[styles.button, beside && styles.buttonBeside, disabled && !busy && { opacity: 0.4 }]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${detail}`}
      accessibilityState={{ disabled }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={Colors.white} />
      ) : (
        <>
          <Ionicons name="flame" size={20} color={Colors.white} />
          <View style={styles.buttonTexts}>
            <Text style={styles.buttonTitle}>{title}</Text>
            <Text style={styles.buttonDetail}>{detail}</Text>
          </View>
        </>
      )}
    </TouchableOpacity>
  );
}

/** On Review done: the streak of each language whose goal this review met */
export function GoalMetCard({ met }: { met: GoalMet }) {
  const name = nameOfLanguage(met.language);
  return (
    <View style={styles.card} accessible accessibilityLabel={`${met.days}-day ${name} streak. Today's goal met, ${met.today} of ${met.goal} words`}>
      <Ionicons name="flame" size={28} color={Colors.warning} />
      <View style={styles.cardTexts}>
        <Text style={styles.cardTitle}>{`${met.days}-day ${name} streak`}</Text>
        <Text style={styles.lineText}>{`Today's goal met, ${met.today} of ${met.goal} words`}</Text>
      </View>
      <Text style={styles.flag}>{getFlagForLanguage(met.language)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: GOAL_LINE_HEIGHT, paddingLeft: LEVEL_INDENT },
  flame: { width: LEVEL_ICON, alignItems: 'flex-start' },
  goal: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 7 },
  lineText: { fontSize: 12, color: Colors.textSecondary },
  // Gives way first where the row is narrow, so the words beside it stay on one line
  track: { width: 44, minWidth: 14, flexShrink: 1, height: 5, borderRadius: 3, backgroundColor: 'rgba(255, 255, 255, 0.12)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  met: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  days: { fontWeight: '700' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.button,
    backgroundColor: Colors.primary,
  },
  buttonBeside: { flex: 1, minWidth: 0, paddingHorizontal: 8 },
  buttonTexts: { flexShrink: 1, alignItems: 'center' },
  buttonTitle: { fontSize: 16, fontWeight: '600', color: Colors.white, textAlign: 'center' },
  buttonDetail: { fontSize: 12, color: Colors.white, textAlign: 'center' },
  card: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(253, 203, 110, 0.45)',
    backgroundColor: 'rgba(253, 203, 110, 0.08)',
  },
  cardTexts: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.text },
  flag: { fontSize: 22 },
});
