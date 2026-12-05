import React, { createContext, useContext, useEffect } from 'react';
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

/** The delays of the answered quiz's pieces: the language pill first, then top down (ms) */
export const REVEAL = { language: 0, word: 150, context: 300, facts: 450, skills: 600, fill: 750, actions: 900 };
