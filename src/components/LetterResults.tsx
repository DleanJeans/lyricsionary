import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { hasAlphabetVoice, useLetters } from '../hooks/useLetters';
import { ALPHABETS } from '../languages/alphabets';
import { knownLetters } from '../utils/letters';
import { Text } from './Text';

export interface LetterResult {
  letter: string;
  right: boolean;
  /** This answer made it known */
  known: boolean;
}

/** On Review done: how each letter of the round went */
export default function LetterResults({ results }: { results: LetterResult[] }) {
  const progress = useLetters();
  // The courses this round asked
  const asked = ALPHABETS.filter((a) => results.some((r) => a.all.includes(r.letter)));
  const counts = asked.map((a) => `${asked.length > 1 ? `${a.language} ` : ''}${knownLetters(a, progress, hasAlphabetVoice(a))} of ${a.all.length} known`);
  return (
    <View style={[ui.card, styles.card]}>
      <View style={styles.head}>
        <Text style={[ui.sectionLabel, { flex: 1 }]}>Letters</Text>
        <Text style={styles.count}>{counts.join(', ')}</Text>
      </View>
      <View style={styles.chips}>
        {results.map((r) => {
          const color = r.right ? Colors.success : Colors.danger;
          return (
            <View key={r.letter} style={[styles.chip, { borderColor: color }]}>
              <Text style={styles.letter}>{r.letter}</Text>
              <Text style={[styles.tag, { color }]}>{r.known ? 'Known' : r.right ? '+25' : 'Missed'}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', padding: 12, gap: 8 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  count: { fontSize: 12, color: Colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  letter: { fontSize: 19, fontWeight: '700', color: Colors.text },
  tag: { fontSize: 13 },
});
