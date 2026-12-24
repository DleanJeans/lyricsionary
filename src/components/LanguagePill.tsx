import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';
import { LANGUAGES, isSameLanguage } from '../constants/languages';
import { Text } from './Text';

/** A small pill with a language's code, e.g. FR, so a word like que tells which language it's in */
export default function LanguagePill({ language, languages }: { language?: string; languages?: string[] }) {
  if (!language || language === 'unknown') return null;
  // Monolingual songs don't need it: there is only one language the word could be in
  if ((languages?.length ?? 0) < 2) return null;
  const known = LANGUAGES.find((l) => isSameLanguage(l.name, language) || l.code === language.toLowerCase());
  const code = (known?.code ?? language.slice(0, 2)).toUpperCase();
  return (
    <View style={styles.pill} accessibilityLabel={`Language: ${known?.name ?? language}`}>
      {!!known && <Text style={styles.flag}>{known.flag}</Text>}
      <Text style={styles.text}>{code}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: Radius.badge, backgroundColor: Colors.surface },
  flag: { fontSize: 12, lineHeight: 14, includeFontPadding: false, textAlignVertical: 'center' },
  text: { fontSize: 11, lineHeight: 14, includeFontPadding: false, textAlignVertical: 'center', fontWeight: '700', color: Colors.textSecondary, letterSpacing: 0.4 },
});
