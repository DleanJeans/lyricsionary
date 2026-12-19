import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/**
 * Mark 100%'s icon: "100" underlined twice, drawn in the app's own type like the 💯 emoji, so it looks the
 * same on every device (the emoji is drawn differently by each system's font)
 */
export default function Mark100Icon({ size = 20, color = Colors.success }: { size?: number; color?: string }) {
  const fontSize = Math.round(size * 0.6);
  return (
    <View style={[styles.box, { width: size + 4, height: size }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={[styles.text, { fontSize, lineHeight: fontSize + 1, color }]}>100</Text>
      <View style={[styles.line, { backgroundColor: color, width: fontSize * 1.9 }]} />
      <View style={[styles.line, { backgroundColor: color, width: fontSize * 1.9 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', gap: 1.5 },
  text: { fontWeight: '800', fontStyle: 'italic', letterSpacing: -0.3, includeFontPadding: false },
  line: { height: 1.5, borderRadius: 1 },
});
