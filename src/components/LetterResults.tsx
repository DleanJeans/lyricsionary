import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { ALPHABET } from '../utils/letters';
import { Text } from './Text';

export interface LetterResult {
  letter: string;
  right: boolean;
  /** This answer made it known */
  known: boolean;
}

/** On Review done: how each letter of the round went */
export default function LetterResults({ results, known }: { results: LetterResult[]; known: number }) {
  return (
    <View style={[ui.card, styles.card]}>
      <View style={styles.head}>
        <Text style={[ui.sectionLabel, { flex: 1 }]}>Letters</Text>
        <Text style={styles.count}>{`${known} of ${ALPHABET.length} known`}</Text>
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
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { fontSize: 12, color: Colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  letter: { fontSize: 19, fontWeight: '700', color: Colors.text },
  tag: { fontSize: 13 },
});
