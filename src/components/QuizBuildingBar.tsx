import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/** A small bar at the bottom of the quiz while the rest of its quizzes are built in the background */
export default function QuizBuildingBar({ building }: { building?: { done: number; total: number } }) {
  const insets = useSafeAreaInsets();
  const fraction = useSharedValue(0);
  useEffect(() => {
    if (building) fraction.value = withTiming(building.done / Math.max(1, building.total), { duration: 250 });
  }, [building, fraction]);
  const fill = useAnimatedStyle(() => ({ width: `${fraction.value * 100}%` }));
  if (!building) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: 6 + insets.bottom }]}>
      <Text style={styles.label}>{`Building ${building.done}/${building.total} quizzes...`}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fill]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, gap: 3, alignItems: 'center' },
  label: { fontSize: 11, color: Colors.textMuted },
  track: { height: 3, borderRadius: 2, alignSelf: 'stretch', backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primary },
});
