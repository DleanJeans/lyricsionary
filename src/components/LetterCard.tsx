import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Colors, Radius, ui } from '../constants/theme';
import { hasRussianVoice, useWordSources } from '../hooks/useLetters';
import { RUSSIAN_LETTERS, russianSyllable, upperAndLower } from '../languages/russianAlphabet';
import { lineTokens } from '../utils/letters';
import LetterSpeaker from './LetterSpeaker';
import { HandLetter, LetterPad } from './LetterStrokes';
import { Text } from './Text';

// A serif italic has the Cyrillic italic's own shapes (т as m), which a slanted sans doesn't
const ITALIC_FONT = Platform.select({ ios: 'Times New Roman', web: 'Georgia, "Times New Roman", serif', default: 'serif' });

/** A letter met: its three shapes, its sound, what fools, a word with it, and the pad to trace it */
export default function LetterCard({ letter, onDrawing }: { letter: string; onDrawing?: (drawing: boolean) => void }) {
  const data = RUSSIAN_LETTERS[letter];
  const sources = useWordSources();
  const line = useMemo(() => sources().lines.find((l) => lineTokens(l).includes(data.word))?.trim(), [data.word, sources]);
  const fools = /^Looks/.test(data.note ?? '');
  const ear = hasRussianVoice();
  return (
    <View style={{ gap: 8 }}>
      <View style={[ui.card, styles.forms]}>
        <View style={styles.form}>
          <Text style={styles.printed}>{upperAndLower(letter)}</Text>
          <Text style={styles.caption}>Printed</Text>
        </View>
        <View style={styles.form}>
          <Text style={[styles.italic, { fontFamily: ITALIC_FONT }]}>{letter}</Text>
          <Text style={styles.caption}>Italic</Text>
        </View>
        <View style={styles.form}>
          <HandLetter letter={letter} size={56} />
          <Text style={styles.caption}>By hand</Text>
        </View>
      </View>
      <View style={styles.row}>
        {ear && <LetterSpeaker text={russianSyllable(letter)} />}
        <View style={{ flex: 1 }}>
          <Text style={styles.like}>{data.like}</Text>
          <Text style={styles.ipa}>{data.ipa || 'silent'}</Text>
        </View>
      </View>
      {data.note ? (
        <View style={[styles.note, fools && styles.warn]}>
          {fools && <Ionicons name="alert-circle-outline" size={18} color={Colors.warning} />}
          <Text style={[styles.noteText, fools && { color: Colors.warning }]}>{data.note}</Text>
        </View>
      ) : null}
      <View style={[ui.card, styles.example]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.word}>
            {[...data.word].map((c, i) => (
              <Text key={i} style={[styles.word, c === letter && { color: Colors.success }]}>{c}</Text>
            ))}
            <Text style={styles.meaning}>{`  ${data.meaning}`}</Text>
          </Text>
          {line ? <Text style={styles.line}>{line}</Text> : null}
          <Text style={styles.caption}>{line ? 'From your songs' : 'A common word'}</Text>
        </View>
        {ear && <LetterSpeaker text={data.word} size={36} label={`Hear ${data.word}`} />}
      </View>
      <LetterPad key={letter} letter={letter} onDrawing={onDrawing} />
    </View>
  );
}

const styles = StyleSheet.create({
  forms: { flexDirection: 'row', alignItems: 'flex-end', paddingVertical: 10, borderRadius: Radius.card },
  form: { flex: 1, alignItems: 'center', gap: 2 },
  printed: { fontSize: 44, fontWeight: '600', color: Colors.text },
  italic: { fontSize: 46, fontStyle: 'italic', color: Colors.text },
  caption: { fontSize: 12, color: Colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  like: { fontSize: 18, fontWeight: '600', color: Colors.text },
  ipa: { fontSize: 14, color: Colors.textSecondary },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  warn: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: 'rgba(253, 203, 110, 0.1)' },
  noteText: { flex: 1, fontSize: 14, color: Colors.textSecondary },
  example: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  word: { fontSize: 18, fontWeight: '600', color: Colors.text },
  meaning: { fontSize: 14, fontWeight: '400', color: Colors.textSecondary },
  line: { fontSize: 14, color: Colors.text },
});
