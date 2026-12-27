import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/** Swipe handlers for a bar: what an upward and a downward swipe do */
export function useSwipe(onUp: () => void, onDown: () => void) {
  const latest = useRef({ onUp, onDown });
  latest.current = { onUp, onDown };
  return useRef(
    PanResponder.create({
      // Capture, so a swipe that starts on a pill or button still counts; a tap still reaches the button
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        // A short flick counts as much as a long drag
        const up = g.dy < -14 || (g.dy < -6 && g.vy < -0.3);
        const down = g.dy > 14 || (g.dy > 6 && g.vy > 0.3);
        if (up) latest.current.onUp();
        else if (down) latest.current.onDown();
      },
    })
  ).current;
}

/**
 * Slides its children under whatever is above it while collapsed, and back out when not. It moves on the UI thread:
 * played by JavaScript, a word opening held it up, then it showed whole, went and came again (LYR-564)
 */
export default function FoldAway({ collapsed, onSwipeUp, onSwipeDown, children }: { collapsed: boolean; onSwipeUp?: () => void; onSwipeDown?: () => void; children: React.ReactNode }) {
  const open = useSharedValue(collapsed ? 0 : 1);
  const [height, setHeight] = useState<number | null>(null);
  const [startsAway] = useState(collapsed);
  const swipe = useSwipe(() => onSwipeUp?.(), () => onSwipeDown?.());
  useEffect(() => {
    open.value = withTiming(collapsed ? 0 : 1, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [collapsed, open]);
  const style = useAnimatedStyle(() => ({
    opacity: open.value,
    ...(height === null ? {} : { height: open.value * height }),
  }), [height]);
  return (
    <Animated.View
      // Until it's measured: away, or as tall as what's in it
      style={[{ overflow: 'hidden', height: startsAway ? 0 : height ?? undefined }, style]}
      pointerEvents={collapsed ? 'none' : 'auto'}
      {...(onSwipeUp || onSwipeDown ? swipe.panHandlers : {})}
    >
      <View
        style={height === null && !startsAway ? undefined : { position: 'absolute', left: 0, right: 0, top: 0 }}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      >
        {children}
      </View>
    </Animated.View>
  );
}
