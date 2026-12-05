import React, { createContext, useContext, useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

/** An answered quiz comes in piece by piece from the top; one shown again (Back from Look up) doesn't replay */
export const RevealInstant = createContext(false);

/** Pops its children in after `delay` ms: from slightly above and smaller, springing into place */
export default function Reveal({ delay = 0, children, style }: { delay?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const instant = useContext(RevealInstant);
  const p = useSharedValue(instant ? 1 : 0);
  useEffect(() => {
    if (!instant) p.value = withDelay(delay, withSpring(1, { damping: 14, stiffness: 170 }));
  }, []);
  const animated = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 1.6),
    transform: [{ translateY: (1 - p.value) * -14 }, { scale: 0.94 + 0.06 * p.value }],
  }));
  return <Animated.View style={[animated, style]}>{children}</Animated.View>;
}

/** The delays of the answered quiz's pieces, top down (ms) */
export const REVEAL = { word: 0, context: 100, facts: 200, skills: 300, fill: 450, actions: 700, language: 850 };
