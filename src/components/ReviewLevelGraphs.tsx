import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { getFlagForLanguage, getLanguageNameFromCode } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useLevelSeries } from '../hooks/useLevelSeries';
import { fillsScreen, levelUpsOfReview, loadReachedLevels, reachedLevels, reviewReached, showLevelUps, useLevelUps } from '../services/levelUps';
import { track } from '../utils/celebration';
import { lastDays, type DayRange } from '../utils/levelHistory';
import { leadRow, type LevelUp, type ReachedLevels } from '../utils/levelUps';
import { knownGained, knownIn, signedWords, type LanguageLevelRows, type LevelGainRow } from '../utils/reviewLevels';
import { SKILL_ICONS, SKILL_NAMES, type Skill } from '../utils/skills';
import { measure, Piece } from './Celebration';
import { CefrPill } from './CefrLevel';
import DayRangeBar from './DayRangeBar';
import LevelGraph, { type LevelGraphProps } from './LevelGraph';
import { GRAPH_DIM, GRAPH_UP, GraphLevelUp } from './LevelUp';
import { Text } from './Text';

/** A review's graphs start at a week, short enough to see what it added */
const START_DAYS = 7;
/** Two languages stand side by side from this width */
const SIDE_BY_SIDE = 620;

const n = (value: number) => (Math.round(value * 10) / 10).toLocaleString('en-US');

/** The language's quizzed skills, then the average with the language's own words gained */
const rowsOf = (gain: LanguageLevelRows): LevelGainRow[] => [...gain.skills, { ...gain.average, points: gain.points, words: gain.words }];

/** The skill a language opens on: what got to a new level, else the one whose line the review moved most, else the one with the most points */
const firstSkill = (gain: LanguageLevelRows, up?: LevelUp) =>
  (up && leadRow(up).skill) ??
  [...gain.skills].sort((a, b) => Math.abs(knownGained(b)) - Math.abs(knownGained(a)) || Math.abs(b.points) - Math.abs(a.points))[0]?.skill ?? 'average';

function SkillChip({ row, on, onPress, reached, tagged }: { row: LevelGainRow; on: boolean; onPress: () => void; /** The new level the review got it to, shown once `tagged`; its room is kept from the start, so nothing moves */ reached?: string; tagged?: boolean }) {
  const name = row.skill === 'average' ? 'Average' : SKILL_NAMES[row.skill];
  return (
    <TouchableOpacity style={[styles.chip, on && styles.chipOn]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${name}, ${signedWords(row.words)} words${reached ? `, reached ${reached}` : ''}`}>
      <Ionicons name={(row.skill === 'average' ? 'stats-chart-outline' : SKILL_ICONS[row.skill]) as any} size={14} color={on ? Colors.primaryLight : Colors.textSecondary} />
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{name}</Text>
      {reached ? (
        <View style={tagged ? undefined : styles.unseen}>
          <Pop key={String(tagged)} on={!!tagged}>
            <CefrPill level={reached} small />
          </Pop>
        </View>
      ) : null}
      <Text style={[styles.chipGain, row.words < 0 && styles.lost, row.words === 0 && styles.none]}>{signedWords(row.words)}</Text>
    </TouchableOpacity>
  );
}

/** Pops its children in once */
function Pop({ on, children }: { on: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  if (!on || reduced) return <>{children}</>;
  return <Piece total={420} moves={[[0, { s: 1 }], [130, { s: 1.6 }, 'ease-in-out'], [420, { s: 1 }]]}>{children}</Piece>;
}

/** The green line has got to its end by then (LevelGraph's Tail) */
const TAIL_MS = 1500;
const LOOK_MS = 250;

/**
 * What the review reached (LYR-580). A skill's level is celebrated over its graph once that's in view, one language after
 * another; the average's fills the screen. `phase` is where a language is: the old level still up, playing, or done.
 */
function useReviewLevelUps(gains: LanguageLevelRows[], live: boolean) {
  const reduced = useReducedMotion();
  // By the levels reached before this review, whatever is written down meanwhile
  const [before, setBefore] = useState<ReachedLevels | null>(null);
  useEffect(() => {
    if (live) void loadReachedLevels().then(() => setBefore(reachedLevels()));
  }, [live]);
  const found = useMemo(() => (live && before ? levelUpsOfReview(gains, before) : []), [gains, live, before]);
  const [phases, setPhases] = useState<Record<string, 'playing' | 'done'>>({});
  const roots = useRef<Record<string, View | null>>({});
  const latest = useRef({ gains, found });
  latest.current = { gains, found };
  // What's still to be shown, if Review done is left first
  const left = useRef<LevelUp[]>([]);
  useEffect(() => {
    if (!before) return;
    let timer: ReturnType<typeof setTimeout>;
    const done = (language: string, phase: 'playing' | 'done') => setPhases((p) => ({ ...p, [language]: phase }));
    const next = () => {
      const up = left.current.find((u) => !fillsScreen(u)) ?? left.current[0];
      if (!up) return;
      // Not under the staircase
      if (useLevelUps.getState().current) {
        timer = setTimeout(next, LOOK_MS);
        return;
      }
      const show = (whole: LevelUp) => {
        left.current = left.current.filter((u) => u !== whole);
        done(whole.language, 'done');
        if (fillsScreen(whole)) showLevelUps([whole]);
        timer = setTimeout(next, LOOK_MS);
      };
      if (fillsScreen(up) || reduced) return show(up);
      void measure(roots.current[up.language]).then((box) => {
        if (!left.current.includes(up)) return;
        const seen = !!box && box.y > 0 && box.y + box.height * 0.8 < Dimensions.get('window').height;
        if (!seen) {
          // Further down the page: one that fills the screen goes first
          const whole = left.current.find(fillsScreen);
          if (whole) show(whole);
          else timer = setTimeout(next, LOOK_MS);
          return;
        }
        left.current = left.current.filter((u) => u !== up);
        done(up.language, 'playing');
        timer = setTimeout(() => {
          done(up.language, 'done');
          next();
        }, GRAPH_UP.total);
      });
    };
    // The last answer may be saved as this opens, so it's counted only now
    timer = setTimeout(() => {
      left.current = latest.current.found;
      reviewReached(latest.current.gains);
      next();
    }, TAIL_MS);
    return () => {
      clearTimeout(timer);
      const missed = left.current;
      left.current = [];
      showLevelUps(missed);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [before]);
  return { found, phases, roots };
}

/** Level progress as graphs (LYR-432): each language's words by day, with what the review added in green at the end */
export default function ReviewLevelGraphs({ gains, until }: { gains: LanguageLevelRows[]; /** When a past review ended; none right after a review */ until?: number }) {
  const [picked, setPicked] = useState<Record<string, Skill | 'average'>>({});
  const [width, setWidth] = useState(0);
  const seriesOf = useLevelSeries(gains.map((g) => g.language), until);
  const live = until === undefined;
  const { found, phases, roots } = useReviewLevelUps(gains, live);
  const shown = gains.map((gain) => {
    const rows = rowsOf(gain);
    const up = found.find((u) => u.language === gain.language);
    const row = rows.find((r) => r.skill === picked[gain.language]) ?? rows.find((r) => r.skill === firstSkill(gain, up))!;
    return { gain, rows, row, up, series: seriesOf(gain.language, row.skill) };
  });
  const { days } = shown[0].series;
  const count = days.length;
  const [dragged, setDragged] = useState<DayRange | null>(null);
  const range = dragged && dragged.to < count ? dragged : lastDays(count, START_DAYS);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lines = useMemo(() => shown.map((s) => s.series.points), shown.map((s) => s.series.points));
  const beside = gains.length > 1 && width >= SIDE_BY_SIDE;
  return (
    <View style={styles.box} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Text style={styles.title}>Level progress</Text>
      <DayRangeBar days={days} lines={lines} range={range} live={live} onChange={setDragged} />
      <View style={beside ? styles.grid : styles.stack}>
        {shown.map(({ gain, rows, row, up, series }) => {
          const name = getLanguageNameFromCode(gain.language) ?? gain.language;
          const moved = knownGained(row);
          const atEnd = range.to === count - 1;
          return (
            <LanguageLevel
              key={gain.language}
              rootRef={(node) => { roots.current[gain.language] = node; }}
              style={beside && styles.half}
              gain={gain}
              name={name}
              rows={rows}
              row={row}
              up={up}
              phase={phases[gain.language]}
              onPick={(skill) => setPicked((p) => ({ ...p, [gain.language]: skill }))}
              graph={{
                language: gain.language,
                days: days.slice(range.from, range.to + 1),
                points: series.points.slice(range.from, range.to + 1),
                height: 140,
                level: row.after.level,
                gained: atEnd ? moved : undefined,
                live,
                label: `${name} ${row.skill === 'average' ? 'Average' : SKILL_NAMES[row.skill]}`,
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

/** One language: its level, its skills and the graph of the one picked, with a new level celebrated over it */
function LanguageLevel({ rootRef, style, gain, name, rows, row, up, phase, onPick, graph }: {
  rootRef: (node: View | null) => void;
  style: object | false;
  gain: LanguageLevelRows;
  name: string;
  rows: LevelGainRow[];
  row: LevelGainRow;
  up?: LevelUp;
  phase?: 'playing' | 'done';
  onPick: (skill: Skill | 'average') => void;
  graph: LevelGraphProps;
}) {
  const reduced = useReducedMotion();
  const pill = useRef<View>(null);
  const box = useRef<View>(null);
  const line = useRef<View>(null);
  // The badge has got to the pill
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setTimeout(() => setLanded(true), GRAPH_UP.lands);
    return () => clearTimeout(timer);
  }, [phase]);
  const isNew = landed || phase === 'done';
  const reached = up?.rows.find((r) => r.skill === row.skill);
  const level = reached && !isNew ? reached.from : row.after.level;
  const dim = useMemo(() => (phase === 'playing' ? track(GRAPH_UP.total, GRAPH_DIM) : null), [phase]);
  const moved = knownGained(row);
  return (
    <View ref={rootRef} collapsable={false} style={[styles.language, style]}>
      <View style={styles.languageRow}>
        <Text style={styles.flag}>{getFlagForLanguage(gain.language)}</Text>
        <Text style={styles.name}>{name}</Text>
        <View ref={pill} collapsable={false}>
          <Pop key={`${!!reached && landed} ${level}`} on={!!reached && landed}>
            {reached && isNew && reduced ? (
              <Animated.View entering={FadeIn.duration(300)}>
                <CefrPill level={level} small />
              </Animated.View>
            ) : (
              <CefrPill level={level} small />
            )}
          </Pop>
        </View>
        <Text style={styles.words}>{moved ? `${n(knownIn(row.before))} → ${n(knownIn(row.after))} words` : `${n(knownIn(row.after))} words`}</Text>
      </View>
      <View style={styles.chips}>
        {rows.map((r) => (
          <SkillChip key={r.skill} row={r} on={r.skill === row.skill} reached={up?.rows.find((u) => u.skill === r.skill)?.level} tagged={isNew} onPress={() => onPick(r.skill)} />
        ))}
      </View>
      <View ref={box} collapsable={false}>
        <Animated.View style={dim as object}>
          <LevelGraph key={row.skill} {...graph} reached={reached ? { level: reached.level, at: line, lit: phase === 'playing' } : undefined} />
        </Animated.View>
      </View>
      {/* The chips count points, the line whole and half words, so points alone can leave it level */}
      {graph.gained === 0 && row.points > 0 && <Text style={styles.note}>A word lifts the line at 50 points and again at 100. These points are on their way there.</Text>}
      {up && phase === 'playing' ? <GraphLevelUp up={up} graph={box} line={line} pill={pill} /> : null}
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
  unseen: { opacity: 0 },
  note: { fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
});
