import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { cefrColor, cefrScale, CEFR_LEVELS, stepsBetween } from '../utils/cefr';
import { dayLabel, graphScale } from '../utils/levelHistory';
import { Piece } from './Celebration';
import { Text } from './Text';
import { sidewaysTouch } from '../utils/sidewaysTouch';

const TOP = 10;
const AXIS = 20;
/** Room at the right for what a review added */
const TAIL = 46;
/** More days than this are drawn as every nth one, so a long range stays quick to drag */
const MAX_LINES = 90;
/** Steps of a level (LYR-583) have their lines only when this few are in view */
const MAX_STEPS = 3;
/** How long a level's line and a step's stay lit */
const LIT = { level: { grow: 380, stays: 2140, goes: 2540, total: 2600 }, step: { grow: 220, stays: 500, goes: 850, total: 900 } };

const n = (value: number) => (Math.round(value * 10) / 10).toLocaleString('en-US');

interface Point {
  x: number;
  y: number;
}

/** A straight line between two points, a thin bar turned around its left end (no SVG library is installed) */
function lineStyle(a: Point, b: Point, thickness: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    position: 'absolute' as const,
    left: a.x,
    top: a.y - thickness / 2,
    height: thickness,
    borderRadius: thickness / 2,
    transformOrigin: '0% 50%',
    transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
    length: Math.hypot(dx, dy),
  };
}

function Line({ a, b, color }: { a: Point; b: Point; color: string }) {
  const { length, ...style } = lineStyle(a, b, 2);
  // A little over each corner, so the pieces join
  return <View style={[style, { width: length + 1, backgroundColor: color }]} />;
}

/** What the review added, drawn from its start to now in green (red when words were lost) */
function Tail({ a, b, color }: { a: Point; b: Point; color: string }) {
  const { length, ...style } = lineStyle(a, b, 3);
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = 0;
    t.value = withDelay(400, withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.cubic) }));
    // Dragging the range moves the line but doesn't play it again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lineAt = useAnimatedStyle(() => ({ width: length * t.value }), [length]);
  const dotAt = useAnimatedStyle(() => ({ left: a.x + (b.x - a.x) * t.value - 5, top: a.y + (b.y - a.y) * t.value - 5 }), [a.x, a.y, b.x, b.y]);
  return (
    <>
      <Animated.View style={[style, { backgroundColor: color }, lineAt]} />
      <Animated.View style={[styles.tailDot, { backgroundColor: color }, dotAt]} />
    </>
  );
}

export interface LevelGraphProps {
  language: string;
  /** The days in view and the words at the end of each */
  days: string[];
  points: number[];
  height: number;
  /** How many words axis marks to aim for, at least */
  marks?: number;
  /** The level the words reach, for the line's color */
  level: string;
  /** Words the review changed the last day by: the line stops before them and they're drawn at the end */
  gained?: number;
  /** The last day is today */
  live: boolean;
  label: string;
  /** The level or step the words just got to (LYR-580): `at` is where its name stands, and its line lights up while `lit` */
  reached?: { level: string; at: React.RefObject<View | null>; lit: boolean };
}

/** A language's words by day, on an axis fitted to the days in view; touching or hovering it reads a day */
export default function LevelGraph({ language, days, points, height, marks = 2, level, gained, live, label, reached: levelUp }: LevelGraphProps) {
  const [width, setWidth] = useState(0);
  const [reading, setReading] = useState<number | null>(null);
  const last = points.length - 1;
  const hasTail = gained !== undefined;
  const line = useMemo(() => (hasTail ? [...points.slice(0, -1), points[last] - gained] : points), [points, hasTail, gained, last]);
  const { lo, hi, ticks } = useMemo(() => graphScale(hasTail ? [...line, points[last]] : line, marks), [line, hasTail, points, last, marks]);
  const left = Math.max(...ticks.map((t) => n(t).length)) * 7 + 8;
  const right = width - (hasTail ? TAIL : 6);
  const bottom = height - AXIS;
  const x = (i: number) => left + ((right - left) * i) / Math.max(1, last);
  const y = (v: number) => bottom - ((bottom - TOP) * (v - lo)) / (hi - lo);
  const color = level === 'A0' ? Colors.primaryLight : cefrColor(level);
  const step = Math.max(1, Math.ceil(last / MAX_LINES));
  const drawn: number[] = [];
  for (let i = last; i > 0; i -= step) drawn.unshift(i);
  drawn.unshift(0);
  const scale = cefrScale(language);
  const steps = stepsBetween(scale, lo, hi);
  const reached = [
    ...scale.words.map((words, i) => ({ words, level: CEFR_LEVELS[i] as string, faint: false })).filter((l) => l.words > lo && l.words < hi),
    ...(steps.length > MAX_STEPS ? [] : steps.map((s) => ({ words: s.words, level: s.label, faint: true }))),
  ];
  const lit = levelUp?.level.includes('.') ? LIT.step : LIT.level;

  const read = (at: number) => setReading(Math.max(0, Math.min(last, Math.round(((at - left) / Math.max(1, right - left)) * last))));
  const touch = (e: GestureResponderEvent) => read(e.nativeEvent.locationX);
  const hover = Platform.OS === 'web' ? { onMouseMove: (e: { nativeEvent: { offsetX: number } }) => read(e.nativeEvent.offsetX), onMouseLeave: () => setReading(null) } : {};
  const shown = reading === null ? null : Math.min(reading, last);
  const tipLeft = shown === null ? 0 : Math.max(left, Math.min(width - TIP, x(shown) - TIP / 2));

  return (
    <View
      style={{ height, alignSelf: 'stretch' }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`${label}: ${n(points[0])} words on ${dayLabel(days[0])}, ${n(points[last])} ${live ? 'now' : `on ${dayLabel(days[last])}`}`}
      pointerEvents="box-only"
      onStartShouldSetResponder={() => true}
      onResponderGrant={touch}
      onResponderMove={touch}
      onResponderRelease={() => setReading(null)}
      onResponderTerminate={() => setReading(null)}
      {...hover}
      {...sidewaysTouch}
    >
      {width > 0 && (
        <>
          {ticks.map((t) => (
            <React.Fragment key={t}>
              <View style={[styles.grid, { left, top: y(t) }]} />
              <Text style={[styles.tick, { width: left - 6, top: y(t) - 8 }]}>{n(t)}</Text>
            </React.Fragment>
          ))}
          {reached.map((l) => (
            <React.Fragment key={l.level}>
              <View style={[styles.grid, { left, top: y(l.words), backgroundColor: cefrColor(l.level) }, l.faint && styles.faint]} />
              <Text style={[styles.level, { left: left + 4, top: y(l.words) - 16, color: cefrColor(l.level) }]}>{l.level}</Text>
              {levelUp?.level === l.level ? (
                <>
                  <View ref={levelUp.at} collapsable={false} style={[styles.levelSpot, { left: left + 4, top: y(l.words) - 16 }]} />
                  {/* Lights up from what the review added, back to where the line starts */}
                  {levelUp.lit ? (
                    <Piece total={lit.total} style={[styles.lit, l.faint && styles.litStep, { left, top: y(l.words) - 1.5, width: width - left, backgroundColor: cefrColor(l.level) }] as any} moves={[[0, { x: (width - left) / 2, sx: 0.02, o: 0 }], [20, { x: (width - left) / 2, sx: 0.02, o: 1 }], [lit.grow, { x: 0, sx: 1, o: 1 }], [lit.stays, { x: 0, sx: 1, o: 1 }], [lit.goes, { x: 0, sx: 1, o: 0 }]]} />
                  ) : null}
                </>
              ) : null}
            </React.Fragment>
          ))}
          <Text style={[styles.day, { left }]}>{dayLabel(days[0])}</Text>
          {hasTail ? (
            <>
              <Text style={[styles.day, styles.beforeDay, { left: x(last) - 30 }]}>Before</Text>
              <Text style={[styles.day, { right: 0 }]}>{live ? 'Now' : 'After'}</Text>
            </>
          ) : (
            <Text style={[styles.day, { right: 0 }]}>{live ? 'Today' : dayLabel(days[last])}</Text>
          )}
          {drawn.slice(1).map((i, k) => (
            <Line key={k} a={{ x: x(drawn[k]), y: y(line[drawn[k]]) }} b={{ x: x(i), y: y(line[i]) }} color={color} />
          ))}
          <View style={[styles.dot, { left: x(last) - 4, top: y(line[last]) - 4, backgroundColor: color }]} />
          {hasTail && (
            <Tail
              a={{ x: x(last) + 4, y: y(line[last]) }}
              b={{ x: width - 8, y: y(points[last]) }}
              color={gained < 0 ? Colors.danger : Colors.success}
            />
          )}
          {shown !== null && (
            <>
              <View style={[styles.cursor, { left: x(shown), height: bottom - TOP }]} />
              <View style={[styles.dot, { left: x(shown) - 4, top: y(line[shown]) - 4, backgroundColor: Colors.white }]} />
              <View style={[styles.tip, { left: tipLeft }]}>
                <Text style={styles.tipText}>{`${dayLabel(days[shown])}: ${n(line[shown])} words`}</Text>
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
}

const TIP = 150;

const styles = StyleSheet.create({
  grid: { position: 'absolute', right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.12)' },
  tick: { position: 'absolute', left: 0, fontSize: 11, lineHeight: 16, textAlign: 'right', color: Colors.textSecondary },
  level: { position: 'absolute', fontSize: 11, lineHeight: 16, fontWeight: '700' },
  faint: { opacity: 0.4 },
  litStep: { height: 3 },
  levelSpot: { position: 'absolute', width: 16, height: 16 },
  lit: { position: 'absolute', height: 4, borderRadius: 2 },
  day: { position: 'absolute', bottom: 0, fontSize: 11, lineHeight: 14, color: Colors.textSecondary },
  beforeDay: { width: 46, textAlign: 'center' },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  tailDot: { position: 'absolute', width: 10, height: 10, borderRadius: 5 },
  cursor: { position: 'absolute', top: TOP, width: 1, backgroundColor: 'rgba(255,255,255,0.5)' },
  tip: { position: 'absolute', top: -14, width: TIP, alignItems: 'center', paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background },
  tipText: { fontSize: 12, color: Colors.text },
});
