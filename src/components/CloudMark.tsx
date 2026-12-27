import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { Colors } from '../constants/theme';

/** The mark of a book saved to Drive (LYR-545): under its cover in the list, on a corner of it in the grid */
export default function CloudMark({ size = 16, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={[styles.mark, style]} accessible accessibilityRole="image" accessibilityLabel="Saved to Drive">
      <Ionicons name="cloud-done" size={size} color={Colors.success} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center' },
});
