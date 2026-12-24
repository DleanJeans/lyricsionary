import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/** What Learn's right panel says before a word is tapped */
export function LearnWordPlaceholder() {
  return (
    <View style={learnSplitStyles.placeholder}>
      <Ionicons name="finger-print-outline" size={40} color={Colors.textMuted} />
      <Text style={learnSplitStyles.placeholderText}>Tap a word to look it up</Text>
    </View>
  );
}

/** Learn's wide split: main part, a line to drag, and the word panel; shared by Learn with and without a song */
export const learnSplitStyles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  left: { flex: 3, minWidth: 0 },
  // A wider strip around the 1px line to grab
  handle: {
    width: 9,
    marginHorizontal: -4,
    zIndex: 1,
    alignItems: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'col-resize', touchAction: 'none', userSelect: 'none' } as object) : null),
  },
  divider: { width: 1, height: '100%', backgroundColor: Colors.border },
  right: { flex: 2, padding: 16 },
  rightLookup: { padding: 0 },
  placeholder: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  placeholderText: { color: Colors.textMuted, fontSize: 14, textAlign: 'center' },
});
