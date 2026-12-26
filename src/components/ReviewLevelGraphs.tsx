import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { getFlagForLanguage, getLanguageNameFromCode } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useLevelSeries } from '../hooks/useLevelSeries';
import { lastDays, type DayRange } from '../utils/levelHistory';
import { knownGained, knownIn, signedWords, type LanguageLevelRows, type LevelGainRow } from '../utils/reviewLevels';
import { SKILL_ICONS, SKILL_NAMES, type Skill } from '../utils/skills';
import { CefrPill } from './CefrLevel';
import DayRangeBar from './DayRangeBar';
import LevelGraph from './LevelGraph';
import { Text } from './Text';

/** A review's graphs start at a week, short enough to see what it added */
const START_DAYS = 7;
/** Two languages stand side by side from this width */
const SIDE_BY_SIDE = 620;

const n = (value: number) => (Math.round(value * 10) / 10).toLocaleString('en-US');

/** The language's quizzed skills, then the average with the language's own words gained */
const rowsOf = (gain: LanguageLevelRows): LevelGainRow[] => [...gain.skills, { ...gain.average, points: gain.points, words: gain.words }];

/** The skill a language opens on: the one whose line the review moved most, else the one with the most points */
const firstSkill = (gain: LanguageLevelRows) =>
  [...gain.skills].sort((a, b) => Math.abs(knownGained(b)) - Math.abs(knownGained(a)) || Math.abs(b.points) - Math.abs(a.points))[0]?.skill ?? 'average';

function SkillChip({ row, on, onPress }: { row: LevelGainRow; on: boolean; onPress: () => void }) {
  const name = row.skill === 'average' ? 'Average' : SKILL_NAMES[row.skill];
  return (
    <TouchableOpacity style={[styles.chip, on && styles.chipOn]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${name}, ${signedWords(row.words)} words`}>
      <Ionicons name={(row.skill === 'average' ? 'stats-chart-outline' : SKILL_ICONS[row.skill]) as any} size={14} color={on ? Colors.primaryLight : Colors.textSecondary} />
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{name}</Text>
      <Text style={[styles.chipGain, row.words < 0 && styles.lost, row.words === 0 && styles.none]}>{signedWords(row.words)}</Text>
    </TouchableOpacity>
  );
}

/** Level progress as graphs (LYR-432): each language's words by day, with what the review added in green at the end */
export default function ReviewLevelGraphs({ gains, until }: { gains: LanguageLevelRows[]; /** When a past review ended; none right after a review */ until?: number }) {
  const [picked, setPicked] = useState<Record<string, Skill | 'average'>>({});
  const [width, setWidth] = useState(0);
  const seriesOf = useLevelSeries(gains.map((g) => g.language), until);
  const shown = gains.map((gain) => {
    const rows = rowsOf(gain);
    const row = rows.find((r) => r.skill === picked[gain.language]) ?? rows.find((r) => r.skill === firstSkill(gain))!;
    return { gain, rows, row, series: seriesOf(gain.language, row.skill) };
  });
  const { days } = shown[0].series;
  const count = days.length;
  const [dragged, setDragged] = useState<DayRange | null>(null);
  const range = dragged && dragged.to < count ? dragged : lastDays(count, START_DAYS);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lines = useMemo(() => shown.map((s) => s.series.points), shown.map((s) => s.series.points));
  const live = until === undefined;
  const beside = gains.length > 1 && width >= SIDE_BY_SIDE;
  return (
    <View style={styles.box} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Text style={styles.title}>Level progress</Text>
      <DayRangeBar days={days} lines={lines} range={range} live={live} onChange={setDragged} />
      <View style={beside ? styles.grid : styles.stack}>
        {shown.map(({ gain, rows, row, series }) => {
          const name = getLanguageNameFromCode(gain.language) ?? gain.language;
          const moved = knownGained(row);
          const atEnd = range.to === count - 1;
          return (
            <View key={gain.language} style={[styles.language, beside && styles.half]}>
              <View style={styles.languageRow}>
                <Text style={styles.flag}>{getFlagForLanguage(gain.language)}</Text>
                <Text style={styles.name}>{name}</Text>
                <CefrPill level={row.after.level} small />
                <Text style={styles.words}>{moved ? `${n(knownIn(row.before))} → ${n(knownIn(row.after))} words` : `${n(knownIn(row.after))} words`}</Text>
              </View>
              <View style={styles.chips}>
                {rows.map((r) => (
                  <SkillChip key={r.skill} row={r} on={r.skill === row.skill} onPress={() => setPicked((p) => ({ ...p, [gain.language]: r.skill }))} />
                ))}
              </View>
              <LevelGraph
                key={row.skill}
                language={gain.language}
                days={days.slice(range.from, range.to + 1)}
                points={series.points.slice(range.from, range.to + 1)}
                height={140}
                level={row.after.level}
                gained={atEnd ? moved : undefined}
                live={live}
                label={`${name} ${row.skill === 'average' ? 'Average' : SKILL_NAMES[row.skill]}`}
              />
              {/* The chips count points, the line whole and half words, so points alone can leave it level */}
              {atEnd && !moved && row.points > 0 && <Text style={styles.note}>A word lifts the line at 50 points and again at 100. These points are on their way there.</Text>}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  title: { fontSize: 13, fontWeight: '700', color: Colors.text },
  stack: { gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  language: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  half: { width: '48%' },
  languageRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 },
  flag: { fontSize: 17, width: 22 },
  name: { fontSize: 15, fontWeight: '700', color: Colors.text },
  words: { marginLeft: 'auto', fontSize: 12, color: Colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, paddingHorizontal: 10, borderRadius: 17, borderWidth: 1, borderColor: Colors.border },
  chipOn: { borderColor: Colors.primaryLight, backgroundColor: Colors.surfaceLight },
  chipText: { fontSize: 12, color: Colors.textSecondary },
  chipTextOn: { color: Colors.text },
  chipGain: { fontSize: 12, fontWeight: '700', color: Colors.success },
  lost: { color: Colors.danger },
  none: { color: Colors.textSecondary },
  note: { fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
});
