import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

/** How long a Review quiz is on screen before its hints show */
export const HINT_DELAY_MS = 10_000;

/** True once `ms` have passed since mounting, or as soon as `now` is */
export function useDelayed(ms: number, now = false): boolean {
  const [done, setDone] = useState(now);
  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(timer);
  }, [done, ms]);
  return done || now;
}

/** Keeps its place, unseen and untappable, until `shown`, then fades up into it, so nothing under it moves */
export default function DelayedReveal({ shown, children }: { shown: boolean; children: React.ReactNode }) {
  if (!shown) {
    return (
      <View style={{ opacity: 0 }} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {children}
      </View>
    );
  }
  return <Animated.View entering={FadeInDown.duration(450)}>{children}</Animated.View>;
}
