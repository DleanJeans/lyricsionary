import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { Colors, getMasteryLevelColor } from '../constants/theme';
import { MASTERY_LEVELS, type MasteryLevel } from '../types';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { allowReviewReminders } from '../services/reviewReminder';
import { allowWordQuizzes, QUIZ_NOTIFICATION_FREQUENCIES, sendTestWordQuiz } from '../services/wordQuizNotification';
import { answersToday, dayStreak, nextDailyGoal, weekDays, weekTotals } from '../utils/activity';
import { useDailyGoal } from '../hooks/useDailyGoal';
import { REMINDER_HOUR, STREAK_SAVER_HOUR } from '../utils/reviewReminder';
import { Text } from './Text';
import { CefrLanguageRows, CefrSheet } from './CefrLevel';
import { cefrByLanguage, type CefrProgress } from '../utils/cefr';

function Stat({ icon, color, value, label }: { icon: keyof typeof Ionicons.glyphMap; color: string; value: number; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label.replace('\n', ' ')}`}>
      <View style={styles.statRow}>
        <Ionicons name={icon} size={18} color={color} />
        <Text style={styles.value}>{value}</Text>
      </View>
      {/* Each label fits on 2 lines, shrinking a little on a narrow screen */}
      <Text style={styles.label} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
    </View>
  );
}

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

/** All saved words as one bar split by level, each level with its count and how many moved into it this week */
function LevelBar({ counts, moved }: { counts: Record<MasteryLevel, number>; moved: Record<MasteryLevel, number> }) {
  const total = MASTERY_LEVELS.reduce((sum, level) => sum + counts[level], 0);
  if (!total) return null;
  return (
    <View
      style={styles.levels}
      accessible
      accessibilityLabel={`${total} words: ${MASTERY_LEVELS.map((l) => `${counts[l]} ${l}, ${moved[l]} more this week`).join('; ')}`}
    >
      <View style={styles.levelsHeader}>
        <Ionicons name="stats-chart" size={16} color={Colors.textSecondary} />
        <Text style={styles.goalText}>{total} words, how they're moving</Text>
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
            <Text style={styles.levelName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{l}</Text>
            <Text style={[styles.levelMoved, !moved[l] && styles.levelMovedNone]}>{moved[l] ? `+${moved[l]} this week` : '-'}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const CHART_HEIGHT = 36;

/** Quiz answers on each of the last 7 days, as bars, today last */
function WeekChart({ days }: { days: { day: string; label: string; answers: number }[] }) {
  const most = Math.max(...days.map((d) => d.answers), 1);
  return (
    <View style={styles.chart} accessible accessibilityLabel={`Answers in the last 7 days: ${days.map((d) => d.answers).join(', ')}`}>
      {days.map((d, i) => (
        <View key={d.day} style={styles.chartColumn}>
          <View style={styles.chartBarArea}>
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

/** The day streak and this week's saved words and level ups, from the activity log */
export default function ProgressStats() {
  const activity = useStore((s) => s.activity);
  const reviewReminder = useStore((s) => s.reviewReminder);
  const setReviewReminder = useStore((s) => s.setReviewReminder);
  const toggleReminder = async (on: boolean) => {
    // Turned on only once notifications are allowed
    if (on && !(await allowReviewReminders())) return;
    await setReviewReminder(on);
  };
  const quizNotification = useStore((s) => s.wordQuizNotification);
  const setQuizNotification = useStore((s) => s.setWordQuizNotification);
  const toggleQuizNotification = async (on: boolean) => {
    if (on && !(await allowWordQuizzes())) return;
    await setQuizNotification({ on });
  };
  const [testStatus, setTestStatus] = React.useState<string | null>(null);
  const sendTest = async () => {
    if (!(await allowWordQuizzes())) return setTestStatus('Allow notifications first');
    const sent = await sendTestWordQuiz(useStore.getState().words, quizNotification);
    setTestStatus(sent ? 'Sent, check your notifications' : 'No due word fits a notification');
  };
  const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
  const reminderTime = clock(REMINDER_HOUR);
  const now = Date.now();
  const streak = dayStreak(activity, now);
  const week = weekTotals(activity, now);
  const words = useStore((s) => s.words);
  const counts = React.useMemo(() => {
    const c: Record<MasteryLevel, number> = { Seen: 0, Recognized: 0, Recalled: 0, Known: 0 };
    for (const w of words) c[w.masteryLevel ?? 'Seen']++;
    return c;
  }, [words]);
  const excludedLanguages = useStore((s) => s.excludedLanguages);
  const cefrLevels = React.useMemo(() => cefrByLanguage(words.filter((w) => !isLanguageExcluded(excludedLanguages, w.language))), [words, excludedLanguages]);
  const [cefrSheet, setCefrSheet] = React.useState<CefrProgress | null>(null);
  const moved: Record<MasteryLevel, number> = { Seen: week.saved, Recognized: week.toRecognized, Recalled: week.toRecalled, Known: week.toKnown };
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Your progress</Text>
      <View style={styles.stats}>
        <Stat icon="flame" color={Colors.warning} value={streak} label="day streak" />
        <Stat icon="bookmark" color={Colors.primaryLight} value={week.saved} label={'words saved\nthis week'} />
        <Stat icon="trending-up" color={Colors.success} value={week.levelUps} label="level ups this week" />
      </View>
      <LevelBar counts={counts} moved={moved} />
      {cefrLevels.length > 0 && (
        <View style={styles.cefr}>
          <View style={styles.levelsHeader}>
            <Ionicons name="school-outline" size={16} color={Colors.textSecondary} />
            <Text style={styles.goalText}>Vocabulary level</Text>
          </View>
          <CefrLanguageRows all={cefrLevels} onPress={setCefrSheet} />
          <CefrSheet progress={cefrSheet} onClose={() => setCefrSheet(null)} />
        </View>
      )}
      <DailyGoal answers={answersToday(activity, now)} />
      {week.answers > 0 && <WeekChart days={weekDays(activity, now)} />}
      {week.answers > 0 && (
        <Text style={styles.caption}>
          {week.answers} quiz {week.answers === 1 ? 'answer' : 'answers'} in the last 7 days
        </Text>
      )}
      {Platform.OS !== 'web' && (
        <View style={styles.reminderRow}>
          <Ionicons name="notifications-outline" size={18} color={Colors.textSecondary} />
          <Text style={styles.reminderText}>Remind me at {reminderTime} when words are due, and at {clock(STREAK_SAVER_HOUR)} before a streak breaks</Text>
          <Switch
            value={reviewReminder}
            onValueChange={(on) => void toggleReminder(on)}
            trackColor={{ true: Colors.primary, false: Colors.border }}
            thumbColor={Colors.white}
            accessibilityLabel="Daily review reminder"
          />
        </View>
      )}
      {Platform.OS !== 'web' && (
        <View style={styles.reminderRow}>
          <Ionicons name="help-circle-outline" size={18} color={Colors.textSecondary} />
          <Text style={styles.reminderText}>Ask me one word in a notification I can answer there, between 9 AM and 9 PM</Text>
          <Switch
            value={quizNotification.on}
            onValueChange={(on) => void toggleQuizNotification(on)}
            trackColor={{ true: Colors.primary, false: Colors.border }}
            thumbColor={Colors.white}
            accessibilityLabel="One-word quiz notification"
          />
        </View>
      )}
      {Platform.OS !== 'web' && quizNotification.on && (
        <View style={styles.reminderRow}>
          <Text style={styles.reminderText}>How often</Text>
          {QUIZ_NOTIFICATION_FREQUENCIES.map((hours) => (
            <TouchableOpacity
              key={hours}
              onPress={() => void setQuizNotification({ everyHours: hours })}
              style={[styles.frequencyChip, quizNotification.everyHours === hours && styles.frequencyChipOn]}
              accessibilityLabel={`Every ${hours} hours`}
            >
              <Text style={[styles.frequencyText, quizNotification.everyHours === hours && styles.frequencyTextOn]}>{hours}h</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {Platform.OS !== 'web' && (
        <View style={styles.reminderRow}>
          <Ionicons name="paper-plane-outline" size={18} color={Colors.textSecondary} />
          <Text style={styles.reminderText}>{testStatus ?? 'Send a test quiz now. Your answer counts.'}</Text>
          <TouchableOpacity onPress={() => void sendTest()} style={styles.frequencyChip} accessibilityLabel="Send a test quiz notification">
            <Text style={styles.frequencyText}>Send</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frequencyChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  frequencyChipOn: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  frequencyText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  frequencyTextOn: {
    color: Colors.white,
  },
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
  stats: {
    flexDirection: 'row',
    gap: 8,
  },
  stat: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 2,
    padding: 10,
    borderRadius: 12,
    backgroundColor: Colors.surfaceLight,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  value: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.text,
  },
  label: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reminderText: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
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
  levelMoved: {
    fontSize: 11,
    color: Colors.success,
  },
  levelMovedNone: {
    color: Colors.textMuted,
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
    height: CHART_HEIGHT,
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
  chartLabel: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  caption: {
    fontSize: 12,
    color: Colors.textMuted,
  },
});
