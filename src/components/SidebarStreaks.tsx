import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { getFlagForLanguage, getLanguageNameFromCode, languageKey } from '../constants/languages';
import { Colors, ui } from '../constants/theme';
import { useLetters } from '../hooks/useLetters';
import { usePersistedState } from '../hooks/usePersistedState';
import { useLearningLanguages } from '../utils/learningLanguages';
import { letterStreakWords } from '../utils/letters';
import { useReadyToCount } from '../hooks/useReadyToCount';
import { useWordsLater } from '../hooks/useStoreWhileShown';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { gradientStyle } from '../utils/gradientStyle';
import { countsFromCache, countsToCache, saveTodayCache, useTodayCache } from '../utils/todayCache';
import {
  dailyWordCounts,
  DEFAULT_STREAK_GOAL,
  goalStreak,
  HIDDEN_STREAKS_KEY,
  isHiddenStreaks,
  isStreakGoals,
  longestStreak,
  monthGrid,
  nextStreakGoal,
  STREAK_GOALS_KEY,
  streakLanguages,
  type GoalStreak,
} from '../utils/languageStreaks';
import { streakDay, streakNoon } from '../utils/wordQuiz';
import Bone from './Bone';
import ProgressRing from './ProgressRing';
import Dialog from './Dialog';
import { Text } from './Text';

const ORANGE = '#E17055';
const FLAME_GRADIENT = gradientStyle(Platform.OS, `linear-gradient(90deg, ${ORANGE}, ${Colors.warning})`);
const MOVE_MS = 400;
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';

const nameOf = (language: string) => {
  const name = getLanguageNameFromCode(language) ?? language;
  return name.charAt(0).toUpperCase() + name.slice(1);
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface Row extends GoalStreak {
  language: string;
}

/** A number that slides to its new value, for the ring (drawn with Views, so not a Reanimated style) */
function useTween(target: number): number {
  const [value, setValue] = React.useState(target);
  const from = React.useRef(target);
  React.useEffect(() => {
    const start = Date.now();
    const begin = from.current;
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / MOVE_MS);
      const v = begin + (target - begin) * (1 - (1 - t) ** 3);
      from.current = v;
      setValue(v);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

function Flame({ lit, size = 14 }: { lit: boolean; size?: number }) {
  return <Ionicons name={lit ? 'flame' : 'flame-outline'} size={size} color={lit ? Colors.warning : Colors.textMuted} />;
}

/** Today's part of the strip: fills toward the goal, purple until it's met */
function TodayBar({ row }: { row: Row }) {
  const fraction = Math.min(1, row.today / row.goal);
  const width = useSharedValue(fraction);
  React.useEffect(() => {
    width.value = withTiming(fraction, { duration: MOVE_MS });
  }, [fraction, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return (
    <View style={[styles.seg, styles.segToday]}>
      <Animated.View style={[styles.todayFill, row.met ? FLAME_GRADIENT : { backgroundColor: Colors.primary }, fill]} />
    </View>
  );
}

function ExpandedRow({ row, onPress }: { row: Row; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${nameOf(row.language)}: ${plural(row.days, 'day')} streak, ${row.today} of ${row.goal} words today. Open the calendar`}
    >
      <View style={styles.rowTop}>
        <Text style={styles.flag}>{getFlagForLanguage(row.language)}</Text>
        <Text style={styles.rowName} numberOfLines={1}>
          {nameOf(row.language)}
        </Text>
        <Flame lit={row.met} />
        <Text style={[styles.days, !row.met && styles.dim]}>{row.days}</Text>
      </View>
      <View style={styles.segs}>
        {row.past.map((met, i) => (
          <View key={i} style={[styles.seg, met && styles.segMet]} />
        ))}
        <TodayBar row={row} />
      </View>
      {row.met ? (
        <View style={styles.needRow}>
          <Ionicons name="checkmark-circle" size={12} color={Colors.success} />
          <Text style={[styles.need, { color: Colors.success }]}>{plural(row.today, 'word')}, today's done</Text>
        </View>
      ) : (
        <Text style={styles.need}>
          <Text style={[styles.need, styles.needCount]}>
            {row.today} / {row.goal} words
          </Text>
          {` · ${row.goal - row.today} more to ${row.days ? `keep the ${row.days}-day streak` : 'start a streak'}`}
        </Text>
      )}
    </Pressable>
  );
}

function RingChip({ row, onPress }: { row: Row; onPress: () => void }) {
  const percent = useTween(Math.min(100, (row.today / row.goal) * 100));
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.ringChip, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${nameOf(row.language)}: ${plural(row.days, 'day')} streak, ${row.today} of ${row.goal} words today. Open the calendar`}
    >
      <ProgressRing percent={percent} size={40} thickness={4} color={row.met ? Colors.warning : Colors.primary} accessibilityLabel="">
        <Text style={styles.ringFlag}>{getFlagForLanguage(row.language)}</Text>
      </ProgressRing>
      <View style={styles.ringDays}>
        <Flame lit={row.met} size={12} />
        <Text style={[styles.days, { fontSize: 12 }, !row.met && styles.dim]}>{row.days}</Text>
      </View>
    </Pressable>
  );
}

/** A month of a language's days: goal days joined into runs, days with some words ringed */
function StreakCalendar({
  rows,
  counts,
  goals,
  language,
  setLanguage,
}: {
  rows: Row[];
  counts: ReturnType<typeof dailyWordCounts>;
  goals: Record<string, number>;
  language: string;
  setLanguage: (language: string) => void;
}) {
  const now = Date.now();
  const today = new Date(streakNoon(now));
  const [month, setMonth] = React.useState(() => ({ year: today.getFullYear(), month: today.getMonth() }));
  const row = rows.find((r) => r.language === language) ?? rows[0];
  if (!row) return null;
  const goal = goals[row.language] ?? DEFAULT_STREAK_GOAL;
  const days = counts.get(row.language);
  const weeks = monthGrid(days, goal, month.year, month.month, now);
  const isThisMonth = month.year === today.getFullYear() && month.month === today.getMonth();
  const goalDays = weeks.flat().filter((d) => d?.met).length;
  const move = (step: number) =>
    setMonth(({ year, month: m }) => ({ year: m + step < 0 ? year - 1 : m + step > 11 ? year + 1 : year, month: (m + step + 12) % 12 }));
  const title = new Date(month.year, month.month, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <View style={{ gap: 12 }}>
      {rows.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {rows.map((r) => (
            <Pressable
              key={r.language}
              onPress={() => setLanguage(r.language)}
              style={[styles.tab, r.language === row.language && styles.tabActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: r.language === row.language }}
            >
              <Text style={styles.flag}>{getFlagForLanguage(r.language)}</Text>
              <Text style={[styles.tabText, r.language === row.language && styles.tabTextActive]}>{nameOf(r.language)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={styles.hero}>
        <Ionicons name={row.met ? 'flame' : 'flame-outline'} size={40} color={row.met ? Colors.warning : Colors.textMuted} />
        <View style={{ flex: 1 }}>
          <Text style={styles.big}>{row.days}</Text>
          <Text style={styles.need}>
            day streak · {row.met ? `today's ${plural(row.today, 'word')} done` : `${row.today} / ${row.goal} words today`}
          </Text>
        </View>
      </View>
      <View style={styles.monthRow}>
        <Pressable onPress={() => move(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Last month">
          <Ionicons name="chevron-back" size={18} color={Colors.textSecondary} />
        </Pressable>
        <Text style={styles.monthTitle}>{title}</Text>
        <Pressable onPress={() => move(1)} disabled={isThisMonth} hitSlop={8} accessibilityRole="button" accessibilityLabel="Next month">
          <Ionicons name="chevron-forward" size={18} color={isThisMonth ? Colors.border : Colors.textSecondary} />
        </Pressable>
      </View>
      <View>
        <View style={styles.week}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <Text key={i} style={styles.weekday}>
              {d}
            </Text>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} style={styles.week}>
            {week.map((d, i) => (
              <View key={i} style={styles.cell}>
                {d?.joinsBefore && i > 0 && !!week[i - 1] && <View style={[styles.band, { left: 0, right: '50%' }]} />}
                {d?.joinsAfter && i < 6 && !!week[i + 1] && <View style={[styles.band, { left: '50%', right: 0 }]} />}
                {d && (
                  <View
                    style={[styles.dot, d.met && FLAME_GRADIENT, !d.met && d.words > 0 && styles.dotPart, d.today && styles.dotToday]}
                    accessible
                    accessibilityLabel={`${d.day}: ${plural(d.words, 'word')}${d.met ? ', goal met' : ''}`}
                  >
                    <Text style={[styles.date, d.met && styles.dateMet, d.future && styles.dateFuture]}>{d.date}</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, FLAME_GRADIENT]} />
          <Text style={styles.need}>{plural(goal, 'word')} met</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, styles.dotPart]} />
          <Text style={styles.need}>Some words</Text>
        </View>
      </View>
      <View style={styles.stats}>
        <View style={styles.stat}>
          <View style={styles.statTop}>
            <Ionicons name="trophy" size={15} color={Colors.warning} />
            <Text style={styles.statValue}>{Math.max(longestStreak(days, goal), row.days)}</Text>
          </View>
          <Text style={styles.need}>Longest streak</Text>
        </View>
        <View style={styles.stat}>
          <View style={styles.statTop}>
            <Ionicons name="calendar-outline" size={15} color={Colors.primaryLight} />
            <Text style={styles.statValue}>{goalDays}</Text>
          </View>
          <Text style={styles.need}>Goal days this month</Text>
        </View>
      </View>
    </View>
  );
}

/**
 * The sidebar (phone and wide): each language's day streak, where a day counts once that many different words in it
 * were answered in quizzes. Expanded, a row has the last 6 days and today's bar toward the goal;
 * collapsed, a ring around the flag. A row opens its calendar; the sliders set goals and hide languages.
 */
export default function SidebarStreaks() {
  // Kept while the phone's sidebar is closed (like Progress): counting every answer of every word for the
  // streaks on each answer slowed the quiz down behind it
  const words = useWordsLater();
  const excluded = useStore((s) => s.excludedLanguages);
  const [learning] = useLearningLanguages();
  const [hidden, setHidden] = usePersistedState<string[]>(HIDDEN_STREAKS_KEY, [], isHiddenStreaks);
  const [goals, setGoals] = usePersistedState<Record<string, number>>(STREAK_GOALS_KEY, {}, isStreakGoals);
  const [collapsed, setCollapsed] = usePersistedState<boolean>('@lyricsionary_streaks_collapsed', false, isBoolean);
  const [choosing, setChoosing] = React.useState(false);
  const [calendar, setCalendar] = React.useState<string | null>(null);
  // The day, so the streaks move on at 4 AM even without a new answer
  const [day, setDay] = React.useState(() => streakDay(Date.now()));
  React.useEffect(() => {
    const timer = setInterval(() => setDay(streakDay(Date.now())), 60_000);
    return () => clearInterval(timer);
  }, []);
  // As last counted until the sidebar is on screen (LYR-534)
  const ready = useReadyToCount();
  const cached = useTodayCache().counts;
  // The alphabet course's answers count like words (LYR-611)
  const letters = useLetters();
  const fresh = React.useMemo(() => (ready ? dailyWordCounts([...words, ...letterStreakWords(letters)]) : null), [ready, words, letters]);
  const kept = React.useMemo(() => countsFromCache(cached), [cached]);
  const counts = fresh ?? kept;
  React.useEffect(() => {
    if (fresh) saveTodayCache({ counts: countsToCache(fresh) });
  }, [fresh]);
  const all = React.useMemo(() => {
    const now = Date.now();
    return streakLanguages(counts, learning)
      .filter((language) => !isLanguageExcluded(excluded, language))
      .map((language): Row => ({ language, ...goalStreak(counts.get(language), goals[language] ?? DEFAULT_STREAK_GOAL, now) }))
      .sort((a, b) => b.days - a.days || b.today - a.today || a.language.localeCompare(b.language));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts, learning, excluded, goals, day]);
  // Languages left a week ago stay out of the way, unless they're being learned; the popup still lists them
  const picked = new Set(learning.map(languageKey));
  const shown = all.filter((r) => !hidden.includes(r.language) && (r.days > 0 || r.recent || picked.has(r.language)));
  const toggle = (key: string, on: boolean) => setHidden(on ? hidden.filter((h) => h !== key) : [...hidden, key]);
  const setGoal = (language: string, step: 1 | -1) =>
    setGoals({ ...goals, [language]: nextStreakGoal(goals[language] ?? DEFAULT_STREAK_GOAL, step) });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={() => setCollapsed(!collapsed)}
          style={styles.headerToggle}
          accessibilityRole="button"
          accessibilityLabel={collapsed ? 'Show streaks in full' : 'Fold streaks'}
        >
          <Ionicons name={collapsed ? 'chevron-forward' : 'chevron-down'} size={14} color={Colors.textSecondary} />
          <Text style={styles.title}>Streaks</Text>
        </Pressable>
        <Pressable onPress={() => setChoosing(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Streak goals and languages">
          <Ionicons name="options-outline" size={16} color={Colors.textSecondary} />
        </Pressable>
      </View>
      {!fresh && !cached ? (
        <Bone raised style={styles.bone} />
      ) : !shown.length ? (
        <Text style={styles.need}>{all.some((r) => !hidden.includes(r.language)) ? 'Answer quizzes to start a streak in a language' : all.length ? 'All streaks are hidden' : 'Answer quizzes to start a streak in a language'}</Text>
      ) : collapsed ? (
        <View style={styles.rings}>
          {shown.map((r) => (
            <RingChip key={r.language} row={r} onPress={() => setCalendar(r.language)} />
          ))}
        </View>
      ) : (
        <View>
          {shown.map((r) => (
            <ExpandedRow key={r.language} row={r} onPress={() => setCalendar(r.language)} />
          ))}
          <View style={styles.segs}>
            {shown[0].past.map((_, i) => (
              <Text key={i} style={[styles.seg, styles.segLabel]}>
                {'SMTWTFS'[new Date(streakNoon(Date.now()) - (6 - i) * 864e5).getDay()]}
              </Text>
            ))}
            <Text style={[styles.seg, styles.segToday, styles.segLabel]}>Today</Text>
          </View>
        </View>
      )}

      <Dialog closeButton scroll visible={!!calendar} title="Streak calendar" icon="calendar-outline" onClose={() => setCalendar(null)}>
        {calendar && <StreakCalendar rows={shown.some((r) => r.language === calendar) ? shown : all} counts={counts} goals={goals} language={calendar} setLanguage={setCalendar} />}
      </Dialog>

      <Dialog closeButton scroll visible={choosing} title="Streaks" icon="flame-outline" onClose={() => setChoosing(false)}>
        <Text style={styles.need}>
          A day counts for a language once you answer quizzes on its goal of different words in it. Tap − or + to change a
          goal.
        </Text>
        {all.map((r) => {
          const on = !hidden.includes(r.language);
          return (
            <View key={r.language} style={styles.setting}>
              <Text style={styles.flag}>{getFlagForLanguage(r.language)}</Text>
              <Text style={styles.rowName}>{nameOf(r.language)}</Text>
              {on ? (
                <View style={styles.stepper}>
                  <Pressable onPress={() => setGoal(r.language, -1)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Lower the ${nameOf(r.language)} goal`}>
                    <Ionicons name="remove" size={16} color={Colors.primaryLight} />
                  </Pressable>
                  <Text style={styles.stepperText}>{plural(r.goal, 'word')}</Text>
                  <Pressable onPress={() => setGoal(r.language, 1)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Raise the ${nameOf(r.language)} goal`}>
                    <Ionicons name="add" size={16} color={Colors.primaryLight} />
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.need}>Hidden</Text>
              )}
              <Switch
                value={on}
                onValueChange={(v) => toggle(r.language, v)}
                trackColor={{ true: Colors.primary, false: Colors.border }}
                thumbColor={Colors.white}
                accessibilityLabel={`Show the ${nameOf(r.language)} streak`}
              />
            </View>
          );
        })}
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  bone: {
    height: 40,
    borderRadius: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  pressed: {
    opacity: 0.7,
  },
  row: {
    marginBottom: 12,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  rowName: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
  },
  flag: {
    fontSize: 14,
  },
  days: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  dim: {
    color: Colors.textSecondary,
  },
  segs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  seg: {
    flex: 1,
    height: 8,
    borderRadius: 2,
    backgroundColor: Colors.surfaceLight,
    overflow: 'hidden',
  },
  segMet: {
    backgroundColor: ORANGE,
  },
  segToday: {
    flex: 3,
  },
  todayFill: {
    height: '100%',
  },
  segLabel: {
    height: 'auto' as unknown as number,
    backgroundColor: 'transparent',
    fontSize: 9,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  needRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 5,
  },
  need: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 0,
  },
  needCount: {
    color: Colors.text,
    fontWeight: '600',
  },
  rings: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  ringChip: {
    alignItems: 'center',
    gap: 3,
  },
  ringFlag: {
    fontSize: 16,
  },
  ringDays: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  tabs: {
    gap: 6,
  },
  // The language chips match the app's filter chips (LYR-183)
  tab: ui.chip,
  tabActive: ui.chipOn,
  tabText: ui.chipText,
  tabTextActive: ui.chipTextOn,
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: `${ORANGE}26`,
  },
  big: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.text,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  week: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    color: Colors.textMuted,
  },
  cell: {
    flex: 1,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  band: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    backgroundColor: `${ORANGE}40`,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    // Never left out: Android turns a border width that goes away into NaN, and a gradient drawn inside a NaN border
    // crashes the app. A ringed day did that when it became a goal day on another language's button (LYR-577)
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotPart: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  dotToday: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.warning,
  },
  date: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  dateMet: {
    color: Colors.surface,
    fontWeight: '700',
  },
  dateFuture: {
    color: Colors.border,
  },
  legend: {
    flexDirection: 'row',
    gap: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
  },
  stat: {
    flex: 1,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  statTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  setting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 40,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stepperText: {
    fontSize: 12,
    color: Colors.text,
  },
});
