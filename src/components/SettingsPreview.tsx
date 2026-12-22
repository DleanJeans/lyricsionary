import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { formatIpa } from '../utils/ipaDisplay';
import { LearnLyricsLine, type LearnLine } from './LearnLyricsView';
import { Text } from './Text';

const NO_UNBLURRED = new Set<string>();

// Shown when the song has no saved words with an emoji or IPA to preview
const SAMPLE_WORDS = [
  { text: 'Bonjour', meaning: 'hello', emoji: '👋', ipa: '/bɔ̃.ʒuʁ/', color: Colors.masteryRecognized },
  { text: 'le', meaning: 'the', emoji: '', ipa: '/lə/', color: Colors.masteryKnown },
  { text: 'monde', meaning: 'world', emoji: '🌍', ipa: '/mɔ̃d/', color: Colors.masterySeen },
];

function SamplePreview({
  showIpa,
  showIpaBrackets,
  showEmoji,
  showMeaning,
  showMasteryLevelColors,
  blurTranslations,
  showTranslations,
}: {
  showIpa: boolean;
  showIpaBrackets: boolean;
  showEmoji: boolean;
  showMeaning: boolean;
  showMasteryLevelColors: boolean;
  blurTranslations: boolean;
  showTranslations: boolean;
}) {
  return (
    <View>
      <View style={styles.sampleLine}>
        {SAMPLE_WORDS.map((word) => (
          <View key={word.text} style={styles.sampleWord}>
            <View style={styles.sampleAnnotations}>
              {showEmoji && !!word.emoji && <Text style={styles.sampleAnnotation}>{word.emoji}</Text>}
              {(showMeaning || showIpa) && (
                <View style={{ alignItems: 'center' }}>
                  {showMeaning && <Text style={styles.sampleAnnotation}>{word.meaning}</Text>}
                  {showIpa && <Text style={styles.sampleAnnotation}>{formatIpa(word.ipa, showIpaBrackets)}</Text>}
                </View>
              )}
            </View>
            <Text style={{ fontSize: 18, color: showMasteryLevelColors ? word.color : Colors.text }}>
              {word.text}
            </Text>
          </View>
        ))}
      </View>
      {showTranslations && (
        <View style={[styles.sampleTranslation, blurTranslations && styles.sampleTranslationBlurred]}>
          <Text style={[{ fontSize: 15, color: Colors.primaryLight }, blurTranslations && styles.blurredText]}>
            Hello world
          </Text>
        </View>
      )}
    </View>
  );
}

/** Live preview of the lyrics with the current settings, for wide layouts where the dialog covers them */
export default function SettingsPreview({
  previewLine,
  previewLineIndex,
  fontSize,
  selectedLanguages,
  reverseLyrics,
  renderPressableText,
  ...show
}: {
  previewLine: LearnLine | null;
  previewLineIndex: number;
  fontSize: number;
  selectedLanguages: string[];
  reverseLyrics: boolean;
  renderPressableText: (text: string, lineIndex: number) => ReactNode;
  showIpa: boolean;
  showIpaBrackets: boolean;
  showEmoji: boolean;
  showMeaning: boolean;
  showMasteryLevelColors: boolean;
  blurTranslations: boolean;
  showTranslations: boolean;
}) {
  return (
    <View style={styles.preview} pointerEvents="none">
      {previewLine ? (
        <LearnLyricsLine
          lines={[]}
          line={previewLine}
          lineIndex={previewLineIndex}
          fontSize={fontSize}
          showTranslations={show.showTranslations}
          selectedLanguages={selectedLanguages}
          blurTranslations={show.blurTranslations}
          unblurredTranslations={NO_UNBLURRED}
          reverse={reverseLyrics && show.showTranslations}
          renderPressableText={renderPressableText}
          onTranslationPress={() => {}}
        />
      ) : (
        <SamplePreview {...show} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    marginTop: 16,
    backgroundColor: Colors.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sampleLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sampleWord: {
    alignItems: 'center',
  },
  sampleAnnotations: {
    minHeight: 14,
    marginBottom: -6,
    flexDirection: 'row',
    gap: 4,
  },
  sampleAnnotation: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  sampleTranslation: {
    alignSelf: 'flex-start',
    marginTop: 4,
    marginHorizontal: -4,
    paddingHorizontal: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  sampleTranslationBlurred: {
    backgroundColor: Colors.surfaceLight,
  },
  blurredText: {
    filter: 'blur(5px)',
  },
});
