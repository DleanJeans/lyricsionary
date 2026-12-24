import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import { chapterEnd } from '../utils/books/chapterEnd';

// The end of a chapter in Read (LYR-239): a small break mark, then a light purple "Next chapter" link with the full title under it.
// Quiet like the rest of the page, in place of the full-width purple button.
export default function ChapterEndLink({ chapter, chapterCount, nextTitle, onNext }: { chapter: number; chapterCount: number; nextTitle?: string; onNext: () => void }) {
  const end = chapterEnd(chapter, chapterCount, nextTitle);
  return (
    <View style={styles.wrap}>
      <Text style={styles.mark} accessibilityElementsHidden importantForAccessibility="no">· · ·</Text>
      {end.kind === 'next' ? (
        <TouchableOpacity style={styles.link} onPress={onNext} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Next chapter: ${end.title}`}>
          <View style={styles.linkRow}>
            <Text style={styles.linkText}>Next chapter</Text>
            <Ionicons name="arrow-forward" size={16} color={Colors.primaryLight} />
          </View>
          <Text style={styles.title}>{end.title}</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.endText}>The end</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', marginTop: 12 },
  mark: { color: Colors.textMuted, fontSize: 15, letterSpacing: 6, marginBottom: 10 },
  link: { alignItems: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, maxWidth: '100%' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkText: { color: Colors.primaryLight, fontWeight: '600', fontSize: 15 },
  title: { color: Colors.textSecondary, fontSize: 14, marginTop: 2, textAlign: 'center', flexShrink: 1 },
  endText: { color: Colors.textMuted, fontSize: 15 },
});
