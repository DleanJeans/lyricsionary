import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import { MASTERY_LEVELS, type MasteryLevel } from '../types';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import { answersToday, nextDailyGoal, weekCaption, weekDays, weekTotals } from '../utils/activity';
import { useDailyGoal } from '../hooks/useDailyGoal';
import { Text } from './Text';
import { CefrLanguageRows, CefrSheet } from './CefrLevel';
import { LEVEL_RANGES } from '../utils/skills';
import { cefrByLanguage, type CefrProgress } from '../utils/cefr';
import { SKILL_ICONS, SKILL_NAMES, SKILLS, type Skill } from '../utils/skills';

/** Today's quiz answers toward a goal of a few a day; tapping the goal changes it */
function DailyGoal({ answers }: { answers: number }) {
  const [goal, setGoal] = useDailyGoal();
  const done = goal > 0 && answers >= goal;
  return (
    <TouchableOpacity
      style={styles.goal}
      onPress={() => setGoal(nextDailyGoal(goal))}
      accessibilityRole="button"
      accessibilityLabel={goal ? `Daily goal: ${answers} of ${goal} answers. Tap to change it` : 'Set a daily goal'}
    >
      <View style={styles.goalRow}>
        <Ionicons name={done ? 'checkmark-circle' : 'flag-outline'} size={16} color={done ? Colors.success : Colors.textSecondary} />
        <Text style={styles.goalText}>
          {goal ? `${Math.min(answers, goal)} of ${goal} answers today` : 'Set a daily goal'}
        </Text>
        <Text style={styles.goalChange}>{goal ? 'Change' : 'Off'}</Text>
      </View>
      {goal > 0 && (
        <View style={styles.goalTrack}>
          <View style={[styles.goalFill, { width: `${Math.min(100, (answers / goal) * 100)}%` }, done && styles.goalFillDone]} />
        </View>
      )}
    </TouchableOpacity>
  );
}

/** All saved words as one bar split by score range, each range with its count */
function LevelBar({ counts }: { counts: Record<MasteryLevel, number> }) {
  const total = MASTERY_LEVELS.reduce((sum, level) => sum + counts[level], 0);
  if (!total) return null;
  return (
    <View
      style={styles.levels}
      accessible
      accessibilityLabel={`${total} words: ${MASTERY_LEVELS.map((l) => `${counts[l]} at ${LEVEL_RANGES[l]}`).join('; ')}`}
    >
      <View style={styles.levelsHeader}>
        <Ionicons name="stats-chart" size={16} color={Colors.textSecondary} />
        <Text style={styles.goalText}>{total} words by score</Text>
      </View>
      <View style={styles.levelBar}>
        {MASTERY_LEVELS.filter((l) => counts[l] > 0).map((l) => (
          <View key={l} style={{ flex: counts[l], backgroundColor: getMasteryLevelColor(l) }} />
        ))}
      </View>
      <View style={styles.levelLegend}>
        {MASTERY_LEVELS.map((l) => (
          <View key={l} style={styles.levelItem}>
            <Text style={styles.levelCount}>{counts[l]}</Text>
            <Text style={styles.levelName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{LEVEL_RANGES[l]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const CHART_HEIGHT = 36;
const CHART_COUNT_HEIGHT = 14;

/** Quiz answers on each of the last 7 days, as bars, today last */
function WeekChart({ days }: { days: { day: string; label: string; answers: number }[] }) {
  const most = Math.max(...days.map((d) => d.answers), 1);
  return (
    <View style={styles.chart} accessible accessibilityLabel={`Answers in the last 7 days: ${days.map((d) => d.answers).join(', ')}`}>
      {days.map((d, i) => (
        <View key={d.day} style={styles.chartColumn}>
          <View style={styles.chartBarArea}>
            {/* Each day's count sits on top of its bar */}
            {d.answers > 0 && (
              <Text style={styles.chartCount} numberOfLines={1}>
                {d.answers}
              </Text>
            )}
            <View
              style={[
                styles.chartBar,
                { height: d.answers ? Math.max(3, (d.answers / most) * CHART_HEIGHT) : 2 },
                !d.answers && styles.chartBarEmpty,
                i === days.length - 1 && styles.chartBarToday,
              ]}
            />
          </View>
          <Text style={styles.chartLabel}>{d.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** The sidebar's progress: the daily goal, the 7-day chart with the week's answers and saved words, words by score and vocabulary level */
export default function ProgressStats() {
  const activity = useStore((s) => s.activity);
  const now = Date.now();
  const week = weekTotals(activity, now);
  const words = useStoreWhileShown((s) => s.words);
  const counts = React.useMemo(() => {
    const c: Record<MasteryLevel, number> = { Seen: 0, Recognized: 0, Recalled: 0, Known: 0 };
    for (const w of words) c[w.masteryLevel ?? 'Seen']++;
    return c;
  }, [words]);
  const excludedLanguages = useStore((s) => s.excludedLanguages);
  const knownLists = useStore((s) => s.knownLists);
  // The skill the vocabulary level shows: Meaning, the other skills, then their average
  const [levelSkill, setLevelSkill] = React.useState<Skill | 'average'>('meaning');
  const cefrLevels = React.useMemo(() => cefrByLanguage(words.filter((w) => !isLanguageExcluded(excludedLanguages, w.language)), knownLists, (l) => isLanguageExcluded(excludedLanguages, l), levelSkill), [words, excludedLanguages, knownLists, levelSkill]);
  const rotateSkill = () => setLevelSkill((cur) => { const order = [...SKILLS, 'average' as const]; return order[(order.indexOf(cur) + 1) % order.length]; });
  const [cefrSheet, setCefrSheet] = React.useState<CefrProgress | null>(null);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Your progress</Text>
      <DailyGoal answers={answersToday(activity, now)} />
      {week.answers > 0 && <WeekChart days={weekDays(activity, now)} />}
      {/* The week in one line, in place of the old stat tiles; each language's streak is in Streaks above */}
      {(week.answers > 0 || week.saved > 0) && <Text style={styles.caption}>{weekCaption(week)}</Text>}
      <LevelBar counts={counts} />
      {cefrLevels.length > 0 && (
        <View style={styles.cefr}>
          <View style={styles.levelsHeader}>
            <Ionicons name="school-outline" size={16} color={Colors.textSecondary} />
            <Text style={[styles.goalText, { flex: 1 }]}>Vocabulary level</Text>
            <TouchableOpacity onPress={rotateSkill} style={styles.skillChip} accessibilityRole="button" accessibilityLabel={`Showing ${levelSkill === 'average' ? 'average' : SKILL_NAMES[levelSkill]}. Tap to show the next skill`}>
              <Ionicons name={(levelSkill === 'average' ? 'stats-chart-outline' : SKILL_ICONS[levelSkill]) as any} size={14} color={Colors.primaryLight} />
              <Text style={styles.skillChipText}>{levelSkill === 'average' ? 'Average' : SKILL_NAMES[levelSkill]}</Text>
              <Ionicons name="sync-outline" size={14} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <CefrLanguageRows all={cefrLevels} onPress={setCefrSheet} />
          <CefrSheet progress={cefrSheet} onClose={() => setCefrSheet(null)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  skillChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: Colors.border },
  skillChipText: { fontSize: 12, color: Colors.text },
  container: {
    gap: 10,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  goal: {
    gap: 6,
    padding: 10,
    borderRadius: 12,
    backgroundColor: Colors.surfaceLight,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  goalText: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
  },
  goalChange: {
    fontSize: 12,
    color: Colors.primaryLight,
  },
  goalTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.border,
    overflow: 'hidden',
  },
  goalFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  goalFillDone: {
    backgroundColor: Colors.success,
  },
  levels: {
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: Colors.surfaceLight,
  },
  cefr: {
    paddingHorizontal: 10,
    paddingTop: 10,
    borderRadius: 12,
    backgroundColor: Colors.surfaceLight,
  },
  levelsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  levelBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    gap: 2,
  },
  levelLegend: {
    flexDirection: 'row',
    gap: 6,
  },
  levelItem: {
    flex: 1,
    gap: 1,
  },
  levelCount: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  levelName: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  chart: {
    flexDirection: 'row',
    gap: 6,
  },
  chartColumn: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  chartBarArea: {
    // Room for the tallest bar plus its count above it
    height: CHART_HEIGHT + CHART_COUNT_HEIGHT,
    justifyContent: 'flex-end',
    alignSelf: 'stretch',
  },
  chartBar: {
    borderRadius: 3,
    backgroundColor: Colors.primaryLight,
  },
  chartBarEmpty: {
    backgroundColor: Colors.border,
  },
  chartBarToday: {
    backgroundColor: Colors.primary,
  },
  chartCount: {
    fontSize: 10,
    lineHeight: CHART_COUNT_HEIGHT,
    fontWeight: '600',
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  chartLabel: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  caption: {
    fontSize: 12,
    color: Colors.textMuted,
  },
});
