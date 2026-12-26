import { useState } from 'react';
import { shortcut } from '../utils/webShortcuts';
import { PixelRatio, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { chapterLabelFont } from '../utils/books/chapterLabel';
import { Text } from './Text';

// A book's chapter button with the chapter's full name: as wide as its row with the chevron at the right edge, or with `hug` only as wide as the name (the Read header, LYR-443)
export default function ChapterSelectButton({ label, accessibilityLabel, onPress, hug, shortcutKey }: { label: string; accessibilityLabel: string; onPress: () => void; hug?: boolean; shortcutKey?: string }) {
  const [width, setWidth] = useState(0);
  return (
    <TouchableOpacity {...(shortcutKey && shortcut(shortcutKey))} style={[styles.button, hug ? styles.buttonHug : styles.fill]} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <Text style={[styles.text, hug ? styles.textHug : styles.fill, chapterLabelFont(label.length, width, PixelRatio.getFontScale())]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {label}
      </Text>
      <Ionicons name="chevron-down" size={14} color={Colors.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, paddingVertical: 2, borderRadius: 8, backgroundColor: Colors.surface },
  // Never under `hug`: on the phone `flex` still sets the basis to 0 when flexBasis says 'auto', unlike the web, and
  // the button shrank to nothing with its name a letter a line (LYR-479)
  fill: { flex: 1 },
  text: { color: Colors.textSecondary },
  buttonHug: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto', minWidth: 0, minHeight: 32, paddingHorizontal: 10 },
  textHug: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto', color: Colors.text },
});
