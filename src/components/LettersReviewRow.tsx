import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, Tint } from '../constants/theme';
import { hasAlphabetVoice, useLetters } from '../hooks/useLetters';
import type { Alphabet } from '../languages/alphabets';
import { knownLetters, nextLesson } from '../utils/letters';
import AlphabetModal from './AlphabetModal';
import ProgressRing from './ProgressRing';
import { Text } from './Text';

/** Review setup's row for the letters, with its own due count and tick, and the next lesson's button (LYR-611) */
export default function LettersReviewRow({ alphabet, due, on, onToggle, divider }: { alphabet: Alphabet; due: number; on: boolean; onToggle: () => void; divider: boolean }) {
  const progress = useLetters();
  const [open, setOpen] = useState<'grid' | 'lesson' | null>(null);
  const total = alphabet.all.length;
  const known = knownLetters(alphabet, progress, hasAlphabetVoice(alphabet));
  const lesson = nextLesson(alphabet, progress);
  const name = `${alphabet.language} letters`;
  const checked = on && due > 0;
  return (
    <View style={[divider && styles.divider, checked && { backgroundColor: Tint.selected }]}>
      <View style={styles.row}>
        <TouchableOpacity onPress={() => setOpen('grid')} accessibilityRole="button" accessibilityLabel={`All ${name}`}>
          <ProgressRing size={36} thickness={3} percent={(known / total) * 100} accessibilityLabel={`${known} of ${total} letters known`}>
            <Text style={styles.mark}>{alphabet.mark}</Text>
          </ProgressRing>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.main, !due && { opacity: 0.35 }]}
          onPress={due ? onToggle : () => setOpen('grid')}
          accessibilityRole={due ? 'checkbox' : 'button'}
          accessibilityState={due ? { checked } : undefined}
          accessibilityLabel={`${name}, ${due} due`}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.sub}>{`${known} of ${total} known`}</Text>
          </View>
          <Text style={styles.due}>
            {checked && <Text style={styles.count}>{`${due} / `}</Text>}
            {`${due} due`}
          </Text>
          <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? Colors.primaryLight : Colors.textMuted} />
        </TouchableOpacity>
      </View>
      {lesson >= 0 && (
        <TouchableOpacity style={styles.lesson} onPress={() => setOpen('lesson')} accessibilityRole="button" accessibilityLabel={`Lesson ${lesson + 1}`}>
          <Text style={styles.lessonText}>{`Lesson ${lesson + 1}`}</Text>
          <Text style={styles.lessonLetters}>{[...alphabet.lessons[lesson].letters].join(' ')}</Text>
          <Ionicons name="chevron-forward" size={16} color={Colors.primaryLight} />
        </TouchableOpacity>
      )}
      <AlphabetModal alphabet={alphabet} visible={!!open} startLesson={open === 'lesson'} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  divider: { borderTopWidth: 1, borderTopColor: Colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 12 },
  mark: { fontSize: 15, fontWeight: '700', color: Colors.text },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 15, color: Colors.text },
  sub: { fontSize: 11, color: Colors.textSecondary },
  due: { fontSize: 13, color: Colors.textSecondary },
  count: { fontSize: 13, fontWeight: '700', color: Colors.primaryLight },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 8, minHeight: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.primary },
  lessonText: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
  lessonLetters: { flex: 1, fontSize: 15, color: Colors.text, letterSpacing: 3, textAlign: 'right' },
});
