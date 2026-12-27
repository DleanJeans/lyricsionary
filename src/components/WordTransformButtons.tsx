import React, { useEffect, useLayoutEffect, useState } from 'react';
import { openWordDetails } from '../navigation/embeddedLookup';
import { View, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Text } from './Text';
import type { BookRef } from '../types';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Colors, ui, Radius } from '../constants/theme';
import { getLowercaseVersion, getWordTransforms, hasHyphenInMiddle, isCapitalized } from '../utils/wordTransform';
import { getCachedWiktionaryEntry, hasWiktionaryEntry } from '../utils/wiktionary';
import { findCapitalizedNoun } from '../languages/german/nouns';

interface WordTransformButtonsProps {
  word: string;
  language?: string;
  songId?: string;
  songName?: string;
  artistName?: string;
  book?: BookRef;
  lyricsLine?: string;
  translationLine?: string;
  originalLanguages?: string[];
  source?: 'Learn' | 'Words';
  occurrence?: number;
  hideOriginalWord?: boolean;
  extraWords?: string[];
  /** Small chips without icons after an "Also look up" label */
  compact?: boolean;
  /** A button came or went, before it's drawn */
  onChange?: () => void;
}

export default function WordTransformButtons({
  word,
  language,
  songId,
  songName,
  artistName,
  book,
  lyricsLine,
  translationLine,
  originalLanguages,
  source,
  occurrence,
  hideOriginalWord = false,
  extraWords = [],
  compact = false,
  onChange,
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

  // A German noun typed in lowercase (traum) finds nothing, so its capitalized form is suggested instead
  const wordLanguage = language || originalLanguages?.[0];
  const [capitalizedNoun, setCapitalizedNoun] = useState<string | null>(null);
  useEffect(() => {
    setCapitalizedNoun(null);
    let cancelled = false;
    findCapitalizedNoun(word, wordLanguage).then((noun) => {
      if (!cancelled) setCapitalizedNoun(noun);
    });
    return () => {
      cancelled = true;
    };
  }, [word, wordLanguage]);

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
      ...(isPhrase ? [] : getWordTransforms(word, wordLanguage)),
      ...phraseWords,
      ...hyphenParts,
      ...extraWords,
    ]),
  ].filter((w) => !hideLowercase || w !== lowercaseWord || extraWords.includes(w));

  // Always show at least the original word as a button
  const wordsToShow = hideOriginalWord ? transforms : [word, ...transforms];

  useLayoutEffect(() => onChange?.(), [capitalizedNoun, wordsToShow.length, onChange]);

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
      ...book,
      occurrence,
    }, { navigation });
  };

  const renderButton = (lookupWord: string, index: number) => (
    <TouchableOpacity
      key={`${lookupWord}-${index}`}
      accessibilityLabel={`Look up ${lookupWord}`}
      style={compact ? styles.buttonCompact : styles.button}
      onPress={() => handleLookup(lookupWord)}
    >
      {(!compact || lookupWord === word) && <Ionicons name="search" size={16} color={Colors.primaryLight} />}
      {lookupWord !== word && (
        <Text style={compact ? styles.buttonTextCompact : styles.buttonText}>{lookupWord}</Text>
      )}
    </TouchableOpacity>
  );
  const rowGap = { marginTop: compact ? 10 : 12 };

  if (compact && wordsToShow.length === 0 && !capitalizedNoun) return null;

  return (
    <>
      {capitalizedNoun && (
        <View style={[styles.container, rowGap]}>
          <Text style={styles.label}>TRY LOOK UP:</Text>
          {renderButton(capitalizedNoun, 0)}
        </View>
      )}
      {(wordsToShow.length > 0 || !capitalizedNoun) && (
        <View style={[styles.container, wordsToShow.length > 0 && rowGap]}>
          {compact && <Text style={styles.label}>ALSO LOOK UP</Text>}
          {wordsToShow.map(renderButton)}
        </View>
      )}
    </>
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
  label: ui.sectionLabel,
  buttonCompact: { backgroundColor: Colors.surfaceLight, borderRadius: Radius.button, paddingHorizontal: 10, paddingVertical: 5, maxWidth: '100%' },
  buttonTextCompact: {
    flexShrink: 1,
    ...webWordBreak,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '500',
  },
  button: { ...ui.outlineButtonCompact, maxWidth: '100%' },
  buttonText: { ...ui.outlineCompactText, flexShrink: 1, ...webWordBreak },
});
