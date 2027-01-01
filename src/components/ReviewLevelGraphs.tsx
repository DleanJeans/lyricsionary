import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { getFlagForLanguage, getLanguageNameFromCode, languageKey } from '../constants/languages';
import { Colors } from '../constants/theme';
import { cefrScale, cefrStep, quizzesLeftLabel } from '../utils/cefr';
import { useLevelSeries } from '../hooks/useLevelSeries';
import { fillsScreen, levelUpsOfReview, loadReachedLevels, reachedLevels, reviewReached, showLevelUps, stepsOfReview, useLevelUps } from '../services/levelUps';
import { holdLevelsForReviewDone } from '../utils/earnedPoints';
import { track } from '../utils/celebration';
import { lastDays, type DayRange } from '../utils/levelHistory';
import { leadRow, type LevelUp, type ReachedLevels } from '../utils/levelUps';
import { fullyInView } from '../utils/moreBelow';
import { stepLabel, type StepUp } from '../utils/levelSteps';
import { knownGained, knownIn, signedWords, type LanguageLevelRows, type LevelGainRow } from '../utils/reviewLevels';
import { SKILL_ICONS, SKILL_NAMES, type Skill } from '../utils/skills';
import { measure, Piece } from './Celebration';
import { CefrPill } from './CefrLevel';
import DayRangeBar from './DayRangeBar';
import LevelGraph, { type LevelGraphProps } from './LevelGraph';
import { StepPill } from './LevelStep';
import { GRAPH_DIM, GRAPH_UP, GraphLevelUp } from './LevelUp';
import { useShownArea } from './MoreBelowScroll';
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
            <CefrPill level={reached} small step />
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
 * What the review reached (LYR-580). A skill's level is celebrated over its graph, and a step's badge pops, once the
 * whole of Level progress is in view, one language after another; the average's fills the screen. `phase` is where a language is: the old level still up, playing, or done.
 */
function useReviewLevelUps(gains: LanguageLevelRows[], live: boolean) {
  const reduced = useReducedMotion();
  // By the levels reached before this review, whatever is written down meanwhile
  const [before, setBefore] = useState<ReachedLevels | null>(null);
  useEffect(() => {
    if (live) void loadReachedLevels().then(() => setBefore(reachedLevels()));
  }, [live]);
  const found = useMemo(() => (live && before ? levelUpsOfReview(gains, before) : []), [gains, live, before]);
  // A tenth of a level (LYR-583) only pops its badge, so languages without a new level don't wait for one another
  const steps = useMemo(() => (live && before ? stepsOfReview(gains, before) : []), [gains, live, before]);
  const [settled, setSettled] = useState<Record<string, boolean>>({});
  const [phases, setPhases] = useState<Record<string, 'playing' | 'done'>>({});
  const card = useRef<View>(null);
  // Each language's level badge
  const pills = useRef<Record<string, View | null>>({});
  const shownArea = useShownArea();
  /** Whether all of Level progress is on screen, the language's badge with it */
  const inView = async (language: string) => {
    const [box, pill, area] = await Promise.all([measure(card.current), measure(pills.current[language]), shownArea()]);
    return !!box && !!pill && !!area && fullyInView(box, pill, area);
  };
  const latest = useRef({ gains, found, steps });
  latest.current = { gains, found, steps };
  // No banner for them meanwhile: they're celebrated here
  const counted = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (!live) return;
    const end = holdLevelsForReviewDone((key) => latest.current.gains.some((g) => languageKey(g.language) === key));
    counted.current = end;
    return end;
  }, [live]);
  // What's still to be shown, if Review done is left first
  const left = useRef<LevelUp[]>([]);
  useEffect(() => {
    if (!before) return;
    let timer: ReturnType<typeof setTimeout>;
    const looks = new Set<ReturnType<typeof setTimeout>>();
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
      void inView(up.language).then((seen) => {
        if (!left.current.includes(up)) return;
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
    /** The badge goes to where the review left it, once it can be seen if that's a step to pop */
    const settle = (language: string) => {
      const now = () => setSettled((s) => ({ ...s, [language]: true }));
      if (reduced || !latest.current.steps.some((s) => s.language === language)) return now();
      const look = () =>
        void inView(language).then((seen) => {
          if (gone) return;
          if (seen && !useLevelUps.getState().current) return now();
          const again = setTimeout(() => {
            looks.delete(again);
            look();
          }, LOOK_MS);
          looks.add(again);
        });
      look();
    };
    let gone = false;
    // The last answer may be saved as this opens, so it's counted only now
    timer = setTimeout(() => {
      left.current = latest.current.found;
      reviewReached(latest.current.gains);
      counted.current?.();
      next();
      for (const g of latest.current.gains) if (!latest.current.found.some((u) => u.language === g.language)) settle(g.language);
    }, TAIL_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
      looks.forEach(clearTimeout);
      const missed = left.current;
      left.current = [];
      showLevelUps(missed);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [before]);
  return { found, phases, card, pills, steps, settled };
}

/** Level progress as graphs (LYR-432): each language's words by day, with what the review added in green at the end */
export default function ReviewLevelGraphs({ gains, until }: { gains: LanguageLevelRows[]; /** When a past review ended; none right after a review */ until?: number }) {
  const [picked, setPicked] = useState<Record<string, Skill | 'average'>>({});
  const [width, setWidth] = useState(0);
  const seriesOf = useLevelSeries(gains.map((g) => g.language), until);
  const live = until === undefined;
  const { found, phases, card, pills, steps, settled } = useReviewLevelUps(gains, live);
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
    <View ref={card} collapsable={false} style={styles.box} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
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
              pillRef={(node) => { pills.current[gain.language] = node; }}
              style={beside && styles.half}
              gain={gain}
              name={name}
              rows={rows}
              row={row}
              up={up}
              phase={phases[gain.language]}
              step={steps.find((s) => s.language === gain.language)}
              settled={!live || !!settled[gain.language]}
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
function LanguageLevel({ pillRef, style, gain, name, rows, row, up, phase, step, settled, onPick, graph }: {
  pillRef: (node: View | null) => void;
  style: object | false;
  gain: LanguageLevelRows;
  name: string;
  rows: LevelGainRow[];
  row: LevelGainRow;
  up?: LevelUp;
  phase?: 'playing' | 'done';
  /** The steps of a level the review reached */
  step?: StepUp;
  /** The badge can show where the review left the level */
  settled: boolean;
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
  const isNew = up ? landed || phase === 'done' : settled;
  const reached = up?.rows.find((r) => r.skill === row.skill);
  const was = stepLabel(gain.language, row.before);
  const now = stepLabel(gain.language, row.after);
  const level = isNew ? now : was;
  const stepped = (skill: LevelGainRow['skill']) => step?.rows.find((r) => r.skill === skill);
  // The skill whose badge was up when the review's steps came in: only its number rolls, the others have theirs already
  const [opened, setOpened] = useState<LevelGainRow['skill'] | null>(row.skill);
  if (opened && opened !== row.skill) setOpened(null);
  const rolls = !up && graph.live && settled && opened === row.skill && was !== now;
  // The one the graph opened on has its step on the badge, the others beside their names
  const [first] = useState(row.skill);
  const tagOf = (skill: LevelGainRow['skill']) => up?.rows.find((u) => u.skill === skill)?.level ?? (skill === first && !up ? undefined : stepped(skill)?.passed.slice(-1)[0]);
  const dim = useMemo(() => (phase === 'playing' ? track(GRAPH_UP.total, GRAPH_DIM) : null), [phase]);
  const moved = knownGained(row);
  const { goal, goalLabel } = cefrStep(cefrScale(gain.language), knownIn(row.after));
  const quizzes = quizzesLeftLabel(row.after);
  return (
    <View style={[styles.language, style]}>
      <View style={styles.languageRow}>
        <Text style={styles.flag}>{getFlagForLanguage(gain.language)}</Text>
        <Text style={styles.name}>{name}</Text>
        <View ref={(node) => { pill.current = node; pillRef(node); }} collapsable={false}>
          <Pop key={`${!!reached && landed} ${level}`} on={!!reached && landed}>
            {rolls ? (
              <StepPill from={was} passed={stepped(row.skill)?.passed ?? [now]} pops={!!stepped(row.skill)} />
            ) : reached && isNew && reduced ? (
              <Animated.View entering={FadeIn.duration(300)}>
                <CefrPill level={level} small step />
              </Animated.View>
            ) : (
              <CefrPill level={level} small step />
            )}
          </Pop>
        </View>
        <Text style={styles.words}>{moved ? `${n(knownIn(row.before))} → ${n(knownIn(row.after))} words` : `${n(knownIn(row.after))} words`}</Text>
      </View>
      <View style={styles.chips}>
        {rows.map((r) => (
          <SkillChip key={r.skill} row={r} on={r.skill === row.skill} reached={tagOf(r.skill)} tagged={isNew} onPress={() => onPick(r.skill)} />
        ))}
      </View>
      <View ref={box} collapsable={false}>
        <Animated.View style={dim as object}>
          <LevelGraph key={row.skill} {...graph} reached={reached ? { level: reached.level, at: line, lit: phase === 'playing' } : rolls && !reduced && stepped(row.skill) ? { level: now, at: line, lit: true } : undefined} />
        </Animated.View>
      </View>
      {/* Told once the badge has got there; its room is kept from the start. A past review didn't keep it */}
      {quizzes ? <Text style={[styles.note, !isNew && styles.unseen]}>{`${(goal - Math.round(knownIn(row.after))).toLocaleString('en-US')} to ${goalLabel} · ${quizzes}`}</Text> : null}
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
