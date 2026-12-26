import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { gradientStyle } from '../utils/gradientStyle';

/**
 * A skeleton's grey shape with a sheen sliding over it (LYR-458), still with reduced motion. Its children
 * aren't seen: they give it the size of what's coming. `raised`: it sits on a surface, not the background.
 */
export default function Bone({ style, raised, children }: { style?: StyleProp<ViewStyle>; raised?: boolean; children?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const slide = useSharedValue(0);
  useEffect(() => {
    slide.value = 0;
    if (!reduce) slide.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1);
  }, [reduce, slide]);
  const sheen = useAnimatedStyle(() => ({ transform: [{ translateX: (slide.value * 2 - 1) * width }] }));
  return (
    <View
      style={[styles.bone, raised && styles.raised, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      {!reduce && width > 0 && <Animated.View style={[StyleSheet.absoluteFill, raised ? RAISED_SHEEN : SHEEN, sheen]} />}
      <View style={styles.sizer}>{children}</View>
    </View>
  );
}

const sheenOf = (color: string) => gradientStyle(Platform.OS, `linear-gradient(to right, transparent 0%, ${color} 50%, transparent 100%)`);
const SHEEN = sheenOf(Colors.surfaceLight);
const RAISED_SHEEN = sheenOf(Colors.border);

const styles = StyleSheet.create({
  bone: { overflow: 'hidden', backgroundColor: Colors.surface },
  raised: { backgroundColor: Colors.surfaceLight },
  sizer: { opacity: 0 },
});
