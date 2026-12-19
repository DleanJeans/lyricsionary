import React, { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

/** An answered quiz comes in piece by piece from the top; one shown again (Back from Look up) doesn't replay */
export const RevealInstant = createContext(false);

/** How long each piece takes to pop in (ms) */
export const REVEAL_MS = 300;

/** Pops its children in after `delay` ms: from slightly above and smaller, springing into place */
export default function Reveal({ delay = 0, children, style }: { delay?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const instant = useContext(RevealInstant);
  const p = useSharedValue(instant ? 1 : 0);
  useEffect(() => {
    if (!instant) p.value = withDelay(delay, withTiming(1, { duration: REVEAL_MS, easing: Easing.out(Easing.back(1.6)) }));
  }, []);
  const animated = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 2),
    transform: [{ translateY: (1 - p.value) * -14 }, { scale: 0.94 + 0.06 * p.value }],
  }));
  return <Animated.View style={[animated, style]}>{children}</Animated.View>;
}

/** True when `on` has just turned on: the piece hides at once and pops back in with the rest (not when it mounts already on) */
export function revealsOnTurn(was: boolean, on: boolean) {
  return !was && on;
}

/**
 * A piece that is already showing (the review's skills strip, LYR-153): when `on` turns true it hides
 * and pops back in after `delay` ms, like the pieces of the answer. Its children stay mounted.
 */
export function RevealOnTurn({ on, delay = 0, children, style }: { on: boolean; delay?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(1);
  const was = useRef(on);
  // Before the answer paints, so the strip doesn't flash at its old place
  useLayoutEffect(() => {
    if (revealsOnTurn(was.current, on)) {
      p.value = 0;
      p.value = withDelay(delay, withTiming(1, { duration: REVEAL_MS, easing: Easing.out(Easing.back(1.6)) }));
    }
    was.current = on;
  }, [on]);
  const animated = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 2),
    transform: [{ translateY: (1 - p.value) * -14 }, { scale: 0.94 + 0.06 * p.value }],
  }));
  return <Animated.View style={[animated, style]}>{children}</Animated.View>;
}

/** The delays of the answered quiz's pieces: the language pill first, then top down (ms) */
export const REVEAL = { language: 0, word: 150, context: 300, facts: 450, skills: 600, fill: 750, actions: 900 };
