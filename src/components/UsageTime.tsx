import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { useLanguageUsage, useUsageTime } from '../services/usageTime';
import { useLearningLanguages } from '../utils/learningLanguages';
import { formatUsage, usageRows } from '../utils/usageTime';
import { Text } from './Text';

type RowProps = { start: React.ReactNode; name: string; today: number; week: number; total?: boolean; part?: boolean; open?: boolean; onPress?: () => void };

/** One row of the table: a name, then today's and the last 7 days' time in their own columns. A row that opens has a chevron by its name */
function Row({ start, name, today, week, total, part, open, onPress }: RowProps) {
  const label = `${name}: ${formatUsage(today)} today, ${formatUsage(week)} in the last 7 days`;
  const style = [styles.row, total && styles.totalRow, part && styles.partRow];
  const cells = (
    <>
      {/* In the row's left padding, so it takes no room from the name and the times */}
      {onPress && <Ionicons style={styles.chevron} name={open ? 'chevron-down' : 'chevron-forward'} size={8} color={Colors.textSecondary} />}
      <View style={styles.start}>{start}</View>
      <Text style={[styles.name, total && styles.totalText]}>{name}</Text>
      {/* Both times move to a line of their own when they don't fit beside the name */}
      <View style={styles.times}>
        <Text style={[styles.cell, styles.today, total && styles.totalText, part && styles.partText]}>{formatUsage(today)}</Text>
        <Text style={[styles.cell, styles.week, total && styles.totalText, part && styles.partText]}>{formatUsage(week)}</Text>
      </View>
    </>
  );
  if (!onPress) {
    return (
      <View style={style} accessible accessibilityLabel={label}>
        {cells}
      </View>
    );
  }
  return (
    <TouchableOpacity style={style} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }}>
      {cells}
    </TouchableOpacity>
  );
}

const NO_TIME = { today: 0, week: 0 };
const PARTS = [
  { kind: 'books', name: 'Books', icon: 'book-outline' },
  { kind: 'lyrics', name: 'Lyrics', icon: 'musical-notes-outline' },
] as const;

/** Time spent in the app today and over the last 7 days, in all and per language, as a table for the sidebar */
export default function UsageTime() {
  const { today, week } = useUsageTime();
  const languages = useLanguageUsage();
  const [learning] = useLearningLanguages();
  const rows = usageRows(languages, learning, (language) => ({ language, today: 0, week: 0, books: NO_TIME, lyrics: NO_TIME }));
  // The languages opened to show their time in books and lyrics
  const [opened, setOpened] = useState<string[]>([]);
  const toggle = (language: string) => setOpened((all) => (all.includes(language) ? all.filter((l) => l !== language) : [...all, language]));
  return (
    <View style={styles.card}>
      <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={styles.start}>
          <Ionicons name="time-outline" size={16} color={Colors.textSecondary} />
        </View>
        <Text style={[styles.name, styles.header]}>Time</Text>
        <View style={styles.times}>
          <Text style={[styles.cell, styles.today, styles.header]}>Today</Text>
          <Text style={[styles.cell, styles.week, styles.header]}>7 days</Text>
        </View>
      </View>
      {rows.map((l) => {
        const open = opened.includes(l.language);
        return (
          <React.Fragment key={l.language}>
            <Row
              start={<Text style={styles.flag}>{getFlagForLanguage(l.language)}</Text>}
              name={l.language}
              today={l.today}
              week={l.week}
              open={open}
              onPress={() => toggle(l.language)}
            />
            {open &&
              PARTS.map((p) => (
                <Row key={p.kind} part start={<Ionicons name={p.icon} size={13} color={Colors.textMuted} />} name={p.name} today={l[p.kind].today} week={l[p.kind].week} />
              ))}
          </React.Fragment>
        );
      })}
      <Row start={null} name="Total" today={today} week={week} total />
    </View>
  );
}

// Minimum widths (the columns grow to fit the full text, never clipped); fits "<1m"/"59m" today and "10h 59m" over 7 days, leaving the name room in the narrow web sidebar
const TODAY_WIDTH = 36;
const WEEK_WIDTH = 48;

const styles = StyleSheet.create({
  card: { borderRadius: 12, backgroundColor: Colors.surfaceLight, paddingVertical: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  totalRow: { borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 2, paddingTop: 7 },
  start: { width: 16, alignItems: 'center' },
  chevron: { position: 'absolute', left: 0 },
  times: { flexDirection: 'row', gap: 4, marginLeft: 'auto' },
  flag: { fontSize: 13 },
  name: { flexGrow: 1, fontSize: 12, color: Colors.textSecondary },
  partRow: { paddingVertical: 2 },
  partText: { color: Colors.textSecondary },
  today: { minWidth: TODAY_WIDTH, flexShrink: 0 },
  week: { minWidth: WEEK_WIDTH, flexShrink: 0 },
  cell: { textAlign: 'right', fontSize: 12, fontWeight: '600', color: Colors.text, fontVariant: ['tabular-nums'] },
  header: { fontSize: 10, fontWeight: '600', color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  totalText: { fontWeight: '700', color: Colors.text },
});
