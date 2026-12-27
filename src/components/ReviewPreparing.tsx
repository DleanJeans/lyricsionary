import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import TimedSpinner from './TimedSpinner';
import { Text } from './Text';

/**
 * Shown in Learn's Review while its setup is made (LYR-290): the due words are counted over every saved
 * word, which a phone takes a moment over, so the tap shows at once instead of the screen standing still
 */
export default function ReviewPreparing() {
  return (
    <View style={styles.box} accessibilityRole="progressbar" accessibilityLabel="Preparing your review">
      <TimedSpinner label="Preparing your review" size="small" color={Colors.primaryLight} />
      <Text style={styles.text}>Preparing your review</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  text: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center' },
});
