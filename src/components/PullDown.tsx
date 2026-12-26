import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/**
 * Slides its children down out of the way while `down`, giving up their height as they go, and back up (LYR-394, LYR-413).
 * `gap` is its parent's, which closes up with it, so nothing is left where it was (LYR-427).
 */
export default function PullDown({ down, gap = 0, duration = 220, children }: { down: boolean; gap?: number; duration?: number; children: React.ReactNode }) {
  const open = useSharedValue(down ? 0 : 1);
  const height = useSharedValue(0);
  useEffect(() => {
    open.value = withTiming(down ? 0 : 1, { duration, easing: Easing.out(Easing.cubic) });
  }, [down]);
  // Capped by height only while moving or closed, so what's inside can still grow
  const clip = useAnimatedStyle(() => ({ maxHeight: open.value >= 1 ? 1000 : open.value * height.value, opacity: open.value, marginTop: (open.value - 1) * gap }));
  return (
    <Animated.View style={[styles.clip, clip]} pointerEvents={down ? 'none' : 'auto'} accessibilityElementsHidden={down} importantForAccessibility={down ? 'no-hide-descendants' : 'auto'}>
      <View style={styles.body} onLayout={(e) => { height.value = e.nativeEvent.layout.height; }}>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  // Keeps its own height while the clip around it closes
  body: { flexShrink: 0 },
});
