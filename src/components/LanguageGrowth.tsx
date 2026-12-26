import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useLevelSeries } from '../hooks/useLevelSeries';
import { lastDays, spanLabel, type DayRange } from '../utils/levelHistory';
import { signedWords } from '../utils/reviewLevels';
import { SKILL_NAMES, type Skill } from '../utils/skills';
import DayRangeBar from './DayRangeBar';
import LevelGraph from './LevelGraph';
import { Text } from './Text';

const START_DAYS = 21;

/** The words gained in some days, green when up, for the graph's heading and the skills under it */
export function GrowthGain({ gained, style }: { gained: number; style?: object }) {
  return <Text style={[styles.gain, style, gained < 0 && styles.lost, gained === 0 && styles.none]}>{signedWords(Math.round(gained * 10) / 10)}</Text>;
}

/** The days a language's level page shows and each skill's words by day */
export function useGrowth(language: string) {
  const languages = useMemo(() => [language], [language]);
  const seriesOf = useLevelSeries(languages);
  const [dragged, setDragged] = useState<DayRange | null>(null);
  const count = seriesOf(language, 'meaning').days.length;
  const range = dragged && dragged.to < count ? dragged : lastDays(count, START_DAYS);
  const of = (skill: Skill | 'average') => seriesOf(language, skill);
  const gained = (skill: Skill | 'average') => of(skill).points[range.to] - of(skill).points[range.from];
  return { of, range, setRange: setDragged, gained };
}

/** One skill's words by day, large, with the range under it (LYR-432) */
export default function LanguageGrowth({ language, skill, level, growth }: { language: string; skill: Skill | 'average'; level: string; growth: ReturnType<typeof useGrowth> }) {
  const { of, range, setRange, gained } = growth;
  const { days, points } = of(skill);
  const lines = useMemo(() => [points], [points]);
  const name = skill === 'average' ? 'Average' : SKILL_NAMES[skill];
  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.title}>{`${name} growth`}</Text>
        <View style={styles.headerGain}>
          <GrowthGain gained={gained(skill)} />
          <Text style={styles.sub}>{`words in ${spanLabel(range.to - range.from)}`}</Text>
        </View>
      </View>
      <LevelGraph
        language={language}
        days={days.slice(range.from, range.to + 1)}
        points={points.slice(range.from, range.to + 1)}
        height={210}
        marks={3}
        level={level}
        live={range.to === days.length - 1}
        label={`${name} growth`}
      />
      <DayRangeBar days={days} lines={lines} range={range} live onChange={setRange} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginTop: 14 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8, marginBottom: 6 },
  headerGain: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  title: { fontSize: 14, fontWeight: '700', color: Colors.text },
  sub: { fontSize: 12, color: Colors.textSecondary },
  gain: { fontSize: 14, fontWeight: '700', color: Colors.success },
  lost: { color: Colors.danger },
  none: { color: Colors.textSecondary },
});
