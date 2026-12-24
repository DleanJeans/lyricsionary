import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { WriteToken } from '../utils/writeCompare';
import { Text } from './Text';

interface WriteWordsProps<S extends string> {
  words: WriteToken<S>[];
  /** Looks a word up; without it the words can't be tapped */
  onPressWord?: (word: string) => void;
  /** Under Saved, where a sentence is one of many */
  small?: boolean;
}

/** A checked sentence, each word in the colour of how it did: green right, yellow close, red missed (LYR-347) */
export default function WriteWords<S extends string>({ words, onPressWord, small }: WriteWordsProps<S>) {
  return (
    <View style={styles.tokens}>
      {words.map((t, i) => {
        if (!t.word) {
          return t.text.trim() ? (
            <Text key={i} style={small ? styles.punctSmall : styles.punct}>
              {t.text.trim()}
            </Text>
          ) : null;
        }
        const status = t.status as string;
        const style = [styles.token, small && styles.tokenSmall, tokenStyle[status]];
        const text = <Text style={[small ? styles.tokenTextSmall : styles.tokenText, tokenTextStyle[status]]}>{t.text}</Text>;
        if (!onPressWord) return <View key={i} style={style}>{text}</View>;
        return (
          <TouchableOpacity
            key={i}
            onPress={() => onPressWord(t.text)}
            style={style}
            accessibilityRole="button"
            accessibilityLabel={`${t.text}, ${t.status}${t.match && t.match !== t.text ? `, ${t.match}` : ''}`}
          >
            {text}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const tokenStyle: Record<string, object> = StyleSheet.create({
  right: { backgroundColor: 'rgba(0,184,148,0.14)' },
  close: { backgroundColor: 'rgba(253,203,110,0.15)' },
  hinted: { backgroundColor: 'rgba(162,155,254,0.15)' },
  wrong: { backgroundColor: 'rgba(255,107,107,0.15)', borderBottomWidth: 1.5, borderColor: Colors.danger },
  missed: { backgroundColor: 'rgba(255,107,107,0.15)', borderBottomWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.danger },
});

const tokenTextStyle: Record<string, object> = StyleSheet.create({
  // DeepL's line shown as another way to say it has no marks
  undefined: { color: Colors.text },
  right: { color: Colors.success },
  close: { color: Colors.warning },
  hinted: { color: Colors.primaryLight },
  wrong: { color: Colors.danger },
  missed: { color: Colors.danger },
});

const styles = StyleSheet.create({
  tokens: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, rowGap: 7 },
  token: { borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1 },
  tokenText: { fontSize: 17, lineHeight: 24 },
  tokenSmall: { paddingHorizontal: 3, paddingVertical: 0 },
  tokenTextSmall: { fontSize: 15, lineHeight: 21 },
  punct: { fontSize: 17, lineHeight: 24, color: Colors.textSecondary, marginLeft: -4 },
  punctSmall: { fontSize: 15, lineHeight: 21, color: Colors.textSecondary, marginLeft: -4 },
});
