import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { displayIpa } from '../utils/ipaList';
import type { WiktionaryAudio } from '../utils/wiktionary';
import Bone from './Bone';
import PronunciationAudio from './PronunciationAudio';
import { Text } from './Text';

/**
 * The line under Word Details' word, the same on every tab (LYR-332): its score,
 * flag, first IPA and a button that plays it. The flag and IPA open the Word tab, to change them.
 */
export default function WordDetailsLine({ badge, language, pronunciation, loading, skeleton, onOpenWord, audio, wordId, speechText, onSay }: {
  /** The score pill */
  badge?: React.ReactNode;
  language: string;
  pronunciation: string;
  /** The IPA is still being looked for */
  loading: boolean;
  /** Meanwhile grey shapes stand where the IPA and Play go, instead of a spinner (LYR-458) */
  skeleton?: boolean;
  /** Left out while the word is quizzed: the flag and IPA are then only shown */
  onOpenWord?: () => void;
  audio: WiktionaryAudio[];
  wordId?: string;
  speechText?: string;
  /** Opens the mic to say the word for Speaking (LYR-375); left out where speech can't be recognized */
  onSay?: () => void;
}) {
  const ipa = displayIpa(pronunciation);
  return (
    <View style={styles.line}>
      {badge}
      <TouchableOpacity
        style={styles.word}
        onPress={onOpenWord}
        disabled={!onOpenWord}
        hitSlop={6}
        accessibilityRole={onOpenWord ? 'button' : 'text'}
        accessibilityLabel={!onOpenWord ? `${language}${ipa ? `, ${ipa}` : ''}` : `${language}${ipa ? `, ${ipa}` : ', no IPA'}. Open the Word tab`}
      >
        <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>
        {ipa ? <Text style={styles.ipa}>{ipa}</Text> : loading ? (skeleton ? <Bone raised style={styles.ipaBone} /> : <ActivityIndicator size="small" color={Colors.primary} />) : onOpenWord ? <Text style={styles.add}>Add IPA</Text> : null}
      </TouchableOpacity>
      {/* Play and the mic stay side by side, whatever wraps above them */}
      <View style={styles.buttons}>
      {skeleton && loading && !audio.length && !speechText ? <Bone raised style={styles.playBone} /> : <PronunciationAudio audio={audio} wordId={wordId} speechText={speechText} speechLanguage={language} iconOnly />}
      {onSay ? (
        <TouchableOpacity style={styles.say} onPress={onSay} hitSlop={6} accessibilityRole="button" accessibilityLabel="Say the word">
          <Ionicons name="mic-outline" size={18} color={Colors.primaryLight} />
        </TouchableOpacity>
      ) : null}
      </View>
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
  ipaBone: { width: 92, height: 14, borderRadius: 7 },
  playBone: { width: 34, height: 24, borderRadius: 12 },
  ipa: { flexShrink: 1, fontSize: 15, color: Colors.text },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  say: { backgroundColor: 'rgba(108, 92, 231, 0.15)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  add: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
});
