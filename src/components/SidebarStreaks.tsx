import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { getFlagForLanguage, getLanguageNameFromCode } from '../constants/languages';
import { Colors } from '../constants/theme';
import { usePersistedState } from '../hooks/usePersistedState';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { dayStreak, isActive } from '../utils/activity';
import { isHiddenStreaks, languageStreaks } from '../utils/languageStreaks';
import { localDay } from '../utils/wordQuiz';
import SidebarDialog from './SidebarDialog';
import { Text } from './Text';

/** The hidden list's key for the streak of all languages together */
export const ALL_STREAK = 'all';

const nameOf = (language: string) => {
  const name = getLanguageNameFromCode(language) ?? language;
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** Flame lit once something's done today; an outline while the streak waits for today */
function StreakChip({ flag, label, days, today, a11y }: { flag?: string; label?: string; days: number; today: boolean; a11y: string }) {
  return (
    <View
      style={[styles.chip, today && styles.chipToday]}
      accessible
      accessibilityLabel={`${a11y}: ${days} day streak${today ? '' : ', nothing done yet today'}`}
    >
      {flag ? <Text style={styles.flag}>{flag}</Text> : <Text style={styles.chipLabel}>{label}</Text>}
      <Ionicons name={today ? 'flame' : 'flame-outline'} size={14} color={today ? Colors.warning : Colors.textMuted} />
      <Text style={[styles.days, !today && styles.daysWaiting]}>{days}</Text>
    </View>
  );
}

/**
 * Wide sidebar: the day streak of all languages, then each language's (a quiz answer or a saved word in
 * it that day), longest first. The gear picks which ones show.
 */
export default function SidebarStreaks() {
  const activity = useStore((s) => s.activity);
  const words = useStore((s) => s.words);
  const excluded = useStore((s) => s.excludedLanguages);
  const [hidden, setHidden] = usePersistedState<string[]>('@lyricsionary_hidden_streaks', [], isHiddenStreaks);
  const [choosing, setChoosing] = React.useState(false);
  // The day, so the streaks move on at midnight even without a new answer
  const [day, setDay] = React.useState(() => localDay(Date.now()));
  React.useEffect(() => {
    const timer = setInterval(() => setDay(localDay(Date.now())), 60_000);
    return () => clearInterval(timer);
  }, []);
  const all = React.useMemo(
    () => languageStreaks(words, Date.now(), true).filter((s) => !isLanguageExcluded(excluded, s.language)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [words, excluded, day],
  );
  const now = Date.now();
  const overall = { days: dayStreak(activity, now), today: isActive(activity[localDay(now)]) };
  const shown = all.filter((s) => s.days > 0 && !hidden.includes(s.language));
  const showOverall = !hidden.includes(ALL_STREAK);
  const toggle = (key: string, on: boolean) => setHidden(on ? hidden.filter((h) => h !== key) : [...hidden, key]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Streaks</Text>
        <Pressable onPress={() => setChoosing(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Choose which streaks show">
          <Ionicons name="options-outline" size={16} color={Colors.textSecondary} />
        </Pressable>
      </View>
      {showOverall || shown.length > 0 ? (
        <View style={styles.chips}>
          {showOverall && <StreakChip label="All" days={overall.days} today={overall.today} a11y="All languages" />}
          {shown.map((s) => (
            <StreakChip key={s.language} flag={getFlagForLanguage(s.language)} days={s.days} today={s.today} a11y={nameOf(s.language)} />
          ))}
        </View>
      ) : (
        <Text style={styles.hint}>All streaks are hidden</Text>
      )}
      {showOverall && !shown.length && all.length > 0 && !all.some((s) => s.days > 0) && (
        <Text style={styles.hint}>Answer a quiz or save a word to start a language's streak</Text>
      )}

      <SidebarDialog visible={choosing} title="Streaks" icon="flame-outline" onClose={() => setChoosing(false)}>
        <Text style={styles.hint}>
          A day counts for a language when you answer a quiz on one of its words or save a word in it. The flame lights up once
          today is done.
        </Text>
        {[{ language: ALL_STREAK, days: overall.days }, ...all].map((s) => (
          <View key={s.language} style={styles.row}>
            {s.language === ALL_STREAK ? (
              <Ionicons name="earth-outline" size={18} color={Colors.textSecondary} />
            ) : (
              <Text style={styles.flag}>{getFlagForLanguage(s.language)}</Text>
            )}
            <Text style={styles.rowName}>{s.language === ALL_STREAK ? 'All languages' : nameOf(s.language)}</Text>
            <Text style={styles.rowDays}>{s.days ? `${s.days} ${s.days === 1 ? 'day' : 'days'}` : 'No streak'}</Text>
            <Switch
              value={!hidden.includes(s.language)}
              onValueChange={(on) => toggle(s.language, on)}
              trackColor={{ true: Colors.primary, false: Colors.border }}
              thumbColor={Colors.white}
              accessibilityLabel={`Show the ${s.language === ALL_STREAK ? 'all languages' : nameOf(s.language)} streak`}
            />
          </View>
        ))}
      </SidebarDialog>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
  },
  chipToday: {
    borderColor: `${Colors.warning}66`,
  },
  chipLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  flag: {
    fontSize: 14,
  },
  days: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  daysWaiting: {
    color: Colors.textSecondary,
  },
  hint: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 36,
  },
  rowName: {
    flex: 1,
    fontSize: 14,
    color: Colors.text,
  },
  rowDays: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
});
