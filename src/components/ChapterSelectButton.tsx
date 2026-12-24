import { useState } from 'react';
import { PixelRatio, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { chapterLabelFont } from '../utils/books/chapterLabel';

// The button between a book's chapter arrows: the chapter's full name, with the chevron always at the right edge
export default function ChapterSelectButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel: string; onPress: () => void }) {
  const [width, setWidth] = useState(0);
  return (
    <TouchableOpacity style={styles.button} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <Text style={[styles.text, chapterLabelFont(label.length, width, PixelRatio.getFontScale())]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {label}
      </Text>
      <Ionicons name="chevron-down" size={14} color={Colors.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, paddingVertical: 2, borderRadius: 8, backgroundColor: Colors.surface, flex: 1 },
  text: { color: Colors.textSecondary, flex: 1 },
});
