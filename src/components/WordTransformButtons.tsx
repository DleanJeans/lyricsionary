import React, { useEffect, useState } from 'react';
import { openWordDetails } from '../navigation/embeddedLookup';
import { View, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Text } from './Text';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Colors } from '../constants/theme';
import { getLowercaseVersion, getWordTransforms, hasHyphenInMiddle, isCapitalized } from '../utils/wordTransform';
import { getCachedWiktionaryEntry, hasWiktionaryEntry } from '../utils/wiktionary';

interface WordTransformButtonsProps {
  word: string;
  language?: string;
  songId?: string;
  songName?: string;
  artistName?: string;
  lyricsLine?: string;
  translationLine?: string;
  originalLanguages?: string[];
  source?: 'Learn' | 'Words';
  occurrence?: number;
  hideOriginalWord?: boolean;
  extraWords?: string[];
  /** Small chips without icons after an "Also look up" label */
  compact?: boolean;
}

export default function WordTransformButtons({
  word,
  language,
  songId,
  songName,
  artistName,
  lyricsLine,
  translationLine,
  originalLanguages,
  source,
  occurrence,
  hideOriginalWord = false,
  extraWords = [],
  compact = false,
}: WordTransformButtonsProps) {
  const navigation = useNavigation<any>();

  // Only show the lowercase button once Wiktionary confirms it has an entry
  // (e.g. German nouns only have a capitalized page); a failed check still shows it
  const lowercaseWord = isCapitalized(word) ? getLowercaseVersion(word) : null;
  const [lowercaseCheck, setLowercaseCheck] = useState<{ word: string; exists: boolean | null } | null>(null);
  const lowercaseExists = lowercaseWord
    ? (getCachedWiktionaryEntry(lowercaseWord) ??
      (lowercaseCheck?.word === lowercaseWord ? lowercaseCheck.exists : undefined))
    : undefined;
  const hideLowercase = lowercaseWord !== null && (lowercaseExists === undefined || lowercaseExists === false);

  useEffect(() => {
    if (!lowercaseWord) return;
    let cancelled = false;
    hasWiktionaryEntry(lowercaseWord).then((exists) => {
      if (!cancelled) setLowercaseCheck({ word: lowercaseWord, exists });
    });
    return () => {
      cancelled = true;
    };
  }, [lowercaseWord]);

  // Get all transformed versions of the word
  // A phrase's own words, e.g. give and up in "give up", hört and auf in "hört … auf"
  const phraseWords = /\s/.test(word.trim())
    ? word.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean)
    : [];
  const isPhrase = phraseWords.length > 1;
  // A hyphenated word's parts, e.g. Rappelle and toi in Rappelle-toi
  const hyphenParts = !isPhrase && hasHyphenInMiddle(word)
    ? word.split('-').map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean)
    : [];
  const transforms = [
    ...new Set([
      ...(isPhrase ? [] : getWordTransforms(word, language || originalLanguages?.[0])),
      ...phraseWords,
      ...hyphenParts,
      ...extraWords,
    ]),
  ].filter((w) => !hideLowercase || w !== lowercaseWord || extraWords.includes(w));

  // Always show at least the original word as a button
  const wordsToShow = hideOriginalWord ? transforms : [word, ...transforms];

  const handleLookup = (transformedWord: string) => {
    openWordDetails({
      word: transformedWord,
      songId,
      songName,
      artistName,
      lyricsLine,
      translationLine,
      originalLanguages,
      source,
      occurrence,
    }, { navigation });
  };

  if (compact && wordsToShow.length === 0) return null;

  return (
    <View style={[styles.container, wordsToShow.length > 0 && { marginTop: compact ? 10 : 12 }]}>
      {compact && <Text style={styles.label}>ALSO LOOK UP</Text>}
      {wordsToShow.map((transformedWord, index) => (
        <TouchableOpacity
          key={`${transformedWord}-${index}`}
          accessibilityLabel={`Look up ${transformedWord}`}
          style={compact ? styles.buttonCompact : styles.button}
          onPress={() => handleLookup(transformedWord)}
        >
          {(!compact || transformedWord === word) && <Ionicons name="search" size={16} color={Colors.primary} />}
          {transformedWord !== word && (
            <Text style={compact ? styles.buttonTextCompact : styles.buttonText}>{transformedWord}</Text>
          )}
        </TouchableOpacity>
      ))}
    </View>
  );
}

// Let long words (e.g. German compounds) wrap on web, where unbreakable words overflow by default
const webWordBreak = Platform.OS === 'web' ? ({ wordBreak: 'break-word' } as object) : {};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  buttonCompact: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '100%',
  },
  buttonTextCompact: {
    flexShrink: 1,
    ...webWordBreak,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '500',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.primary,
    gap: 6,
    maxWidth: '100%',
  },
  buttonText: {
    flexShrink: 1,
    ...webWordBreak,
    color: Colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
});
