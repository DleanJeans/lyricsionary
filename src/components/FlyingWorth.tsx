import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import WorthPill from './WorthPill';

/** How long the pill takes to reach the number; the count down starts after it */
export const FLIGHT_MS = 550;

/** Where the pill starts in the header, and how far the points number is from there */
export interface Flight {
  left: number;
  top: number;
  dx: number;
  dy: number;
}

/** A right answer's pill flying into the points left, growing on the way and shrinking into the number (LYR-620) */
export default function FlyingWorth({ points, flight, icon, onLanded }: { points: number; flight: Flight; icon?: string; onLanded?: () => void }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: FLIGHT_MS, easing: Easing.bezier(0.45, 0, 0.7, 1) });
    const landed = onLanded && setTimeout(onLanded, FLIGHT_MS);
    return () => clearTimeout(landed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.55, 1], [1, 1, 0.2]),
    transform: [
      { translateX: interpolate(p.value, [0, 0.55, 1], [0, flight.dx * 0.35, flight.dx]) },
      { translateY: interpolate(p.value, [0, 0.55, 1], [0, flight.dy * 0.75, flight.dy]) },
      { scale: interpolate(p.value, [0, 0.55, 1], [1, 1.5, 0.5]) },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.flying, { left: flight.left, top: flight.top }, style]}>
      <WorthPill points={points} icon={icon} flying />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flying: { position: 'absolute', zIndex: 9 },
});
