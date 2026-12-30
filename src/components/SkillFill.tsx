import React, { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, SharedValue, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { REVEAL_MS } from './Reveal';

/**
 * A skill bar's points as they're drawn: they run to a new value in step with its number counting (LYR-639). `from`
 * is where the bar was before it mounted, for a card that takes another's place as its bar is set.
 */
export function useFilling(points: number, from: number = points): SharedValue<number> {
  const shown = useSharedValue(from);
  useEffect(() => {
    shown.value = withTiming(points, { duration: REVEAL_MS, easing: Easing.out(Easing.cubic) });
  }, [points]);
  return shown;
}

/** One half's fill: the first half fills to 50 points, then the second */
export function HalfFill({ points, half, style }: { points: SharedValue<number>; half: 0 | 1; style: StyleProp<ViewStyle> }) {
  const filled = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(100, points.value * 2 - half * 100))}%` }));
  return <Animated.View style={[style, filled]} />;
}

/** A bar that draws out from the left when its skill unlocks */
export function Unlocked({ animate, delay, children }: { animate: boolean; delay: number; children: React.ReactNode }) {
  const open = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (animate) open.value = withDelay(delay, withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) }));
  }, []);
  const style = useAnimatedStyle(() => ({ width: `${open.value * 100}%`, opacity: Math.min(1, open.value * 2) }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
