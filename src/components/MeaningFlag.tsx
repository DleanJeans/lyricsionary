import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { meaningLanguage } from '../utils/meaningsWiktionary';
import { Text } from './Text';

const ENGLISH_FLAG = require('../../assets/flags/english.png');

/**
 * The flag before a meaning asked on its own, so "a" isn't read as a word of the language being learned (LYR-657).
 * English's is half US, half British, which no emoji has. `language` is the word's.
 */
export default function MeaningFlag({ language }: { language: string }) {
  const of = meaningLanguage(language);
  return (
    <View style={styles.box} accessible accessibilityRole="image" accessibilityLabel={of}>
      {of === 'English' ? <Image source={ENGLISH_FLAG} style={styles.image} /> : <Text style={styles.emoji}>{getFlagForLanguage(of)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  // As tall as the meaning's first line, so it stays beside it when the meaning wraps
  box: { height: 24, justifyContent: 'center' },
  image: { width: 22, height: 16 },
  emoji: { fontSize: 16 },
});
