import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { useLanguageUsage, useUsageTime } from '../services/usageTime';
import { formatUsage } from '../utils/usageTime';
import { Text } from './Text';

/** One row of the table: a name, then today's and the last 7 days' time in their own columns */
function Row({ start, name, today, week, total }: { start: React.ReactNode; name: string; today: number; week: number; total?: boolean }) {
  return (
    <View
      style={[styles.row, total && styles.totalRow]}
      accessible
      accessibilityLabel={`${name}: ${formatUsage(today)} today, ${formatUsage(week)} in the last 7 days`}
    >
      <View style={styles.start}>{start}</View>
      <Text style={[styles.name, total && styles.totalText]}>
        {name}
      </Text>
      <Text style={[styles.cell, styles.today, total && styles.totalText]}>{formatUsage(today)}</Text>
      <Text style={[styles.cell, styles.week, total && styles.totalText]}>{formatUsage(week)}</Text>
    </View>
  );
}

/** Time spent in the app today and over the last 7 days, in all and per language, as a table for the sidebar */
export default function UsageTime() {
  const { today, week } = useUsageTime();
  const languages = useLanguageUsage();
  return (
    <View style={styles.card}>
      <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={styles.start}>
          <Ionicons name="time-outline" size={16} color={Colors.textSecondary} />
        </View>
        <Text style={[styles.name, styles.header]}>Time</Text>
        <Text style={[styles.cell, styles.today, styles.header]}>Today</Text>
        <Text style={[styles.cell, styles.week, styles.header]}>7 days</Text>
      </View>
      {languages.slice(0, 5).map((l) => (
        <Row key={l.language} start={<Text style={styles.flag}>{getFlagForLanguage(l.language)}</Text>} name={l.language} today={l.today} week={l.week} />
      ))}
      <Row start={null} name="Total" today={today} week={week} total />
    </View>
  );
}

// Minimum widths (the columns grow to fit the full text, never clipped); fits "<1m"/"59m" today and "10h 59m" over 7 days, leaving the name room in the narrow web sidebar
const TODAY_WIDTH = 38;
const WEEK_WIDTH = 50;

const styles = StyleSheet.create({
  card: { borderRadius: 12, backgroundColor: Colors.surfaceLight, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 5 },
  totalRow: { borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 2, paddingTop: 7 },
  start: { width: 18, alignItems: 'center' },
  flag: { fontSize: 14 },
  name: { flex: 1, fontSize: 13, color: Colors.textSecondary },
  today: { minWidth: TODAY_WIDTH, flexShrink: 0 },
  week: { minWidth: WEEK_WIDTH, flexShrink: 0 },
  cell: { textAlign: 'right', fontSize: 13, fontWeight: '600', color: Colors.text, fontVariant: ['tabular-nums'] },
  header: { fontSize: 10, fontWeight: '600', color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  totalText: { fontWeight: '700', color: Colors.text },
});
