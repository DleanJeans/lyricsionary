import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { Text } from './Text';

/** A letter or block and what it is, in one of an equation's three places */
type Part = [shape: string, caption: string];

function Equation({ parts: [start, added, block] }: { parts: [Part, Part, Part] }) {
  const part = ([shape, caption]: Part, color: string) => (
    <View style={styles.part}>
      <Text style={[styles.shape, { color }]}>{shape}</Text>
      <Text style={styles.caption}>{caption}</Text>
    </View>
  );
  return (
    <View style={[ui.card, styles.equation]}>
      {part(start, Colors.text)}
      <Text style={styles.sign}>+</Text>
      {part(added, Colors.success)}
      <Text style={styles.sign}>=</Text>
      {part(block, Colors.text)}
    </View>
  );
}

/** Before Korean's first lesson: how its letters stack into blocks (LYR-661) */
export default function BlocksIntro() {
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.text}>Korean letters are written in blocks, one block per syllable.</Text>
      <Equation parts={[['ㅇ', 'consonant'], ['ㅏ', 'vowel'], ['아', 'a']]} />
      <Equation parts={[['ㅇ', 'on top'], ['ㅗ', 'flat vowel'], ['오', 'o']]} />
      <Text style={styles.text}>An upright vowel sits to the right of the consonant, a flat one below it. A second consonant can go at the bottom:</Text>
      <Equation parts={[['아', 'a'], ['ㄴ', 'at the bottom'], ['안', 'an']]} />
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 16, color: Colors.text },
  equation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingVertical: 8, paddingHorizontal: 6 },
  part: { flex: 1, alignItems: 'center' },
  shape: { fontSize: 40, fontWeight: '600' },
  caption: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  sign: { fontSize: 22, color: Colors.textMuted },
});
