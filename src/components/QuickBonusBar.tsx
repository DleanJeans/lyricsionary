import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import type { AnswerTimer } from '../utils/answerTimer';
import { bonusView } from '../utils/quickBonus';
import { Text } from './Text';

/** What the bar needs about the quiz being answered */
export interface QuickBonus {
  label: string;
  /** Seconds */
  limit: number;
  timer: AnswerTimer;
  /** Picked from options, so a new pick times the answer again */
  picks: boolean;
}

const TICK_MS = 100;
/** A missed bar stays this long before it goes */
const MISSED_MS = 3000;
const SLIDE_MS = 350;

/**
 * The Quick Bonus countdown (LYR-406). Gone or not timed, it keeps its space, so nothing jumps. Once `answered` it stops
 * where it is, without its seconds, and `lost` greys it; one already gone by then gives up its space
 */
export default function QuickBonusBar({ label, limit, timer, picks, answered = false, lost = false, style }: QuickBonus & { answered?: boolean; lost?: boolean; style?: StyleProp<ViewStyle> }) {
  const [now, setNow] = useState(() => Date.now());
  const missedAt = useRef<number | null>(null);
  const clock = timer.clock(now);
  const view = clock ? bonusView(clock, limit, picks) : null;
  const missed = view?.phase === 'missed';
  if (!missed) missedAt.current = null;
  else if (missedAt.current === null) missedAt.current = now;
  const away = !view || (missedAt.current !== null && now - missedAt.current >= MISSED_MS);

  useEffect(() => {
    if (answered) return;
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [answered]);

  // A running bar follows each tick; a new pick glides to its time
  const left = lost ? 0 : view?.fill ?? 0;
  const fill = useSharedValue(left);
  const running = view?.phase === 'running';
  useEffect(() => {
    fill.value = withTiming(left, { duration: running ? TICK_MS : SLIDE_MS, easing: running ? Easing.linear : Easing.out(Easing.cubic) });
  }, [left, running]);
  const shown = useSharedValue(away ? 0 : 1);
  useEffect(() => {
    shown.value = withTiming(away ? 0 : 1, { duration: SLIDE_MS, easing: Easing.out(Easing.cubic) });
  }, [away]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const barStyle = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * 14 }] }));

  // Never timed, e.g. a quiz carried on after a reload: no space either
  const timed = useRef(false);
  if (view) timed.current = true;
  if (!timed.current || (answered && away)) return null;

  const late = running && view!.fill * limit < 1.5;
  const gone = missed || lost;
  const locked = !gone && view?.phase === 'locked';
  const color = gone ? Colors.textMuted : locked ? Colors.success : late ? Colors.orange : Colors.warning;
  const text = gone ? 'Quick Bonus missed' : locked ? `${label} locked` : label;
  return (
    <Animated.View style={[styles.wrap, style, barStyle]} pointerEvents="none" accessibilityElementsHidden={away} importantForAccessibility={away ? 'no-hide-descendants' : 'auto'}>
      <View style={styles.row}>
        <Ionicons name={locked ? 'checkmark' : 'flash'} size={14} color={color} />
        <Text style={[styles.label, { color }]}>{text}</Text>
        {clock?.paused ? <Ionicons name="pause" size={11} color={Colors.textSecondary} /> : null}
        {!answered && view?.time ? <Text style={[styles.time, view.last && styles.last]}>{view.time}</Text> : null}
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: color }, fillStyle]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { flex: 1, fontSize: 13, lineHeight: 17, fontWeight: '700' },
  time: { fontSize: 12, color: Colors.textSecondary, fontVariant: ['tabular-nums'] },
  last: { color: Colors.danger, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
