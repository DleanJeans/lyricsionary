import React from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { displayIpa } from '../utils/ipaList';
import type { WiktionaryAudio } from '../utils/wiktionary';
import PronunciationAudio from './PronunciationAudio';
import { Text } from './Text';

/**
 * The line under Word Details' word, the same on every tab (LYR-332): its score (on the phone; the web panel has it
 * beside the word), flag, first IPA and a button that plays it. The flag and IPA open the Word tab, to change them.
 */
export default function WordDetailsLine({ badge, language, pronunciation, loading, onOpenWord, audio, wordId, speechText }: {
  /** The score pill */
  badge?: React.ReactNode;
  language: string;
  pronunciation: string;
  /** The IPA is still being looked for */
  loading: boolean;
  onOpenWord: () => void;
  audio: WiktionaryAudio[];
  wordId?: string;
  speechText?: string;
}) {
  const ipa = displayIpa(pronunciation);
  return (
    <View style={styles.line}>
      {badge}
      <TouchableOpacity
        style={styles.word}
        onPress={onOpenWord}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${language}${ipa ? `, ${ipa}` : ', no IPA'}. Open the Word tab`}
      >
        <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>
        {ipa ? <Text style={styles.ipa}>{ipa}</Text> : loading ? <ActivityIndicator size="small" color={Colors.primary} /> : <Text style={styles.add}>Add IPA</Text>}
      </TouchableOpacity>
      <PronunciationAudio audio={audio} wordId={wordId} speechText={speechText} speechLanguage={language} iconOnly />
    </View>
  );
}

const styles = StyleSheet.create({
  // Wraps rather than cutting a long phrase's IPA
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 10,
    rowGap: 4,
    minHeight: 30,
    paddingHorizontal: 16,
    paddingBottom: 6,
    backgroundColor: Colors.surface,
  },
  word: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  flag: { fontSize: 15 },
  ipa: { flexShrink: 1, fontSize: 15, color: Colors.text },
  add: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
});
