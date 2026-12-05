import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/**
 * A small bar under the quiz while the rest of the review's quizzes are built in the background.
 * Inline (Learn's Quiz mode) the card ends above the tab bar; in a dialog it keeps clear of the
 * system navigation bar.
 */
/** `below`: buttons sit under the bar (Check, Next), and they keep clear of the navigation bar instead */
export default function QuizBuildingBar({ building, inline, below }: { building: { done: number; total: number }; inline?: boolean; below?: boolean }) {
  const insets = useSafeAreaInsets();
  const fraction = useSharedValue(building.done / Math.max(1, building.total));
  useEffect(() => {
    fraction.value = withTiming(building.done / Math.max(1, building.total), { duration: 300 });
  }, [building.done, building.total, fraction]);
  const fill = useAnimatedStyle(() => ({ width: `${fraction.value * 100}%` }));
  return (
    <View
      pointerEvents="none"
      style={[styles.wrap, below && { paddingBottom: 4 }, !inline && !below && { paddingBottom: Math.max(insets.bottom, 48) / 2 }]}
      accessibilityLabel={`Building quizzes, ${building.done} of ${building.total}`}
    >
      <Text style={[styles.label, { fontSize: 11 }]}>{`Building quizzes ${building.done}/${building.total}`}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fill]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 3, alignItems: 'center' },
  label: { color: Colors.textMuted },
  track: { height: 3, borderRadius: 2, alignSelf: 'stretch', backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primary },
});
