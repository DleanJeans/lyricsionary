import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Colors, Radius, ui } from '../constants/theme';
import { useAlphabetLookups } from '../hooks/useAlphabetLookups';
import { hasAlphabetVoice, useWordSources } from '../hooks/useLetters';
import { alphabetOf } from '../languages/alphabets';
import { syllable } from '../languages/hangul';
import { isKoreanVowel } from '../languages/koreanAlphabet';
import { lineTokens } from '../utils/letters';
import Bone from './Bone';
import LetterSpeaker from './LetterSpeaker';
import { Text } from './Text';

// A serif italic has the Cyrillic italic's own shapes (т as m), which a slanted sans doesn't
const ITALIC_FONT = Platform.select({ ios: 'Times New Roman', web: 'Georgia, "Times New Roman", serif', default: 'serif' });
const ON_SCREEN = { from: 0, to: 0 };

/** A letter met: its printed and italic shapes, its sound, what fools, and a word with it */
export default function LetterCard({ letter }: { letter: string }) {
  const alphabet = alphabetOf(letter);
  const { code } = alphabet;
  const data = alphabet.letters[letter];
  const sources = useWordSources();
  const line = useMemo(() => sources(alphabet).lines.find((l) => lineTokens(l, alphabet).includes(data.word))?.trim(), [alphabet, data.word, sources]);
  const fools = /^Looks/.test(data.note ?? '');
  const ear = hasAlphabetVoice(alphabet);
  const paragraphs = useMemo(() => [[data.word]], [data.word]);
  const { ipa, loading } = useAlphabetLookups(alphabet, paragraphs, ON_SCREEN).lookUp(data.word);
  // Russian letters change their shape in italics; Korean ones their place, and a consonant its sound, in a block
  let shapes: [string, string, boolean?][];
  if (!alphabet.blocks) shapes = [[alphabet.upperAndLower(letter), 'Printed'], [letter, 'Italic', true]];
  else if (isKoreanVowel(letter)) shapes = [[letter, 'Letter'], [syllable('ㅇ', letter), 'In a block']];
  else {
    shapes = [[letter, 'Letter'], [syllable(letter, 'ㅏ'), `First: ${data.tile ?? data.latin}`]];
    if (data.last) shapes.push([syllable('ㅇ', 'ㅏ', letter), `Last: ${data.last}`]);
  }
  return (
    <View style={{ gap: 8 }}>
      <View style={[ui.card, styles.forms]}>
        {shapes.map(([shape, caption, italic]) => (
          <View key={caption} style={styles.form}>
            <Text style={italic ? [styles.italic, { fontFamily: ITALIC_FONT }] : styles.printed}>{shape}</Text>
            <Text style={styles.caption}>{caption}</Text>
          </View>
        ))}
      </View>
      <View style={styles.row}>
        {ear && <LetterSpeaker text={alphabet.say(letter)} code={code} />}
        <View style={{ flex: 1 }}>
          <Text style={styles.like}>{data.like}</Text>
          <Text style={styles.ipa}>{data.ipa ? `${data.ipa}${data.ipaMore ?? ''}` : 'silent'}</Text>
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
          <View style={styles.wordRow}>
            <Text style={styles.word} accessibilityLabel={data.word}>
              {[...data.word].map((c, i) => (
                <Text key={i} style={[styles.word, alphabet.lettersOf(c).includes(letter) && { color: Colors.success }]}>{c}</Text>
              ))}
            </Text>
            {ipa ? <Text style={styles.meaning}>{ipa}</Text> : loading ? <Bone style={styles.ipaBone} /> : null}
            <Text style={styles.meaning}>{data.meaning}</Text>
          </View>
          {line ? <Text style={styles.line}>{line}</Text> : null}
          <Text style={styles.caption}>{line ? 'From your songs' : 'A common word'}</Text>
        </View>
        {ear && <LetterSpeaker text={data.word} code={code} size={36} label={`Hear ${data.word}`} />}
      </View>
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
  wordRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  ipaBone: { alignSelf: 'center', width: 48, height: 12, borderRadius: 6 },
  line: { fontSize: 14, color: Colors.text },
});
