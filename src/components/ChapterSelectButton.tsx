import { useState } from 'react';
import { shortcut } from '../utils/webShortcuts';
import { PixelRatio, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { chapterLabelFont } from '../utils/books/chapterLabel';
import { Text } from './Text';

// A book's chapter button with the chapter's full name: as wide as its row, with the chevron at the right edge. `header` is the Read header's lower one, between its arrows
export default function ChapterSelectButton({ label, accessibilityLabel, onPress, shortcutKey, header }: { label: string; accessibilityLabel: string; onPress: () => void; shortcutKey?: string; header?: boolean }) {
  const [width, setWidth] = useState(0);
  return (
    <TouchableOpacity {...(shortcutKey && shortcut(shortcutKey))} style={[styles.button, styles.fill, header && styles.buttonHeader]} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <Text style={[styles.text, styles.fill, header && styles.textHeader, chapterLabelFont(label.length, width, PixelRatio.getFontScale())]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {label}
      </Text>
      <Ionicons name="chevron-down" size={14} color={Colors.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, paddingVertical: 2, borderRadius: 8, backgroundColor: Colors.surface },
  fill: { flex: 1 },
  text: { color: Colors.textSecondary },
  buttonHeader: { minWidth: 0, minHeight: 32, paddingHorizontal: 10 },
  textHeader: { color: Colors.text },
});
