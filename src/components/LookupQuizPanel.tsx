import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useWiktionaryPronunciation } from '../hooks/useWiktionaryPronunciation';
import { useEmbeddedLookup } from '../navigation/embeddedLookup';
import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { ignoreAndDropAutoSaved } from '../utils/autoSavedWord';
import { wordScore } from '../utils/skills';
import HeaderIcon from './HeaderIcon';
import { ListenFromHere } from './ListenBar';
import MasteryLevelBadge from './MasteryLevelBadge';
import { SkipButton } from './MeaningGuess';
import RollingText from './RollingText';
import { Text } from './Text';
import WordDetailsLine from './WordDetailsLine';
import WordDetailsPlaceSwitch from './WordDetailsPlaceSwitch';

interface Props {
  /** The tapped word */
  word: string;
  /** Its saved entry, or none while it's first looked up */
  entry: WordEntry | null | undefined;
  /** The language the word is ignored in */
  language: string;
  /** Its MeaningGuess, or none while it's first looked up */
  quiz?: React.ReactNode;
  onSkip: () => void;
  /** The word was removed: the screen offers it back with Undo */
  onRemoved: (entry: WordEntry) => void;
  /** The book reader: the button that moves the Word Editor, and the voice from the word's sentence */
  placeSwitch?: boolean;
  onListen?: () => void;
  /** How tall it is without scrolling, for the popover to be no taller */
  onHeight?: (height: number) => void;
}

/**
 * LYR-444: the tapped word's meaning quiz on wide screens, in the Word Editor's place (right, left or popover)
 * until it's skipped or answered. Its header is the Word Editor's, so nothing jumps when that opens.
 */
export default function LookupQuizPanel({ word, entry, language, quiz, onSkip, onRemoved, placeSwitch = false, onListen, onHeight }: Props) {
  const deleteWord = useStore((s) => s.deleteWord);
  const toggleIgnoredWord = useStore((s) => s.toggleIgnoredWord);
  const shownWord = entry?.word ?? word;
  const wordLanguage = entry?.language ?? language;
  const wiktionary = useWiktionaryPronunciation(shownWord, wordLanguage, { enabled: !!entry, savedAudio: entry?.audio, needsIpa: !entry?.pronunciation });
  const close = () => useEmbeddedLookup.getState().dismiss();

  const [topHeight, setTopHeight] = useState(0);
  const [bodyHeight, setBodyHeight] = useState(0);
  useEffect(() => {
    // The popover's border is part of its height
    if (topHeight && bodyHeight) onHeight?.(Math.ceil(topHeight + bodyHeight) + 2);
  }, [topHeight, bodyHeight, onHeight]);

  return (
    <View style={styles.container}>
      <View style={styles.top} onLayout={(e) => setTopHeight(e.nativeEvent.layout.height)}>
        <View style={styles.header}>
          <View style={styles.side}>
            <TouchableOpacity onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={Colors.text} />
            </TouchableOpacity>
          </View>
          <View style={styles.titleBox}>
            <RollingText fadeColor={Colors.surface}>
              <Text style={styles.title}>{shownWord}</Text>
            </RollingText>
          </View>
          <View style={[styles.side, styles.actions]}>
            {placeSwitch && <WordDetailsPlaceSwitch />}
            {entry && (
              <>
                <HeaderIcon icon="eye-off-outline" label="Ignore" onPress={() => void ignoreAndDropAutoSaved(entry.word, language, entry, () => toggleIgnoredWord(entry.word, language), deleteWord)} />
                <HeaderIcon
                  icon="trash-outline"
                  label="Unsave word"
                  color={Colors.danger}
                  onPress={() => {
                    // Closed first, so the word isn't saved again as a new word being tapped
                    close();
                    onRemoved(entry);
                    void deleteWord(entry.id);
                  }}
                />
              </>
            )}
          </View>
        </View>
        <WordDetailsLine
          badge={<MasteryLevelBadge level={entry?.masteryLevel} score={entry ? wordScore(entry) : undefined} isNew={!entry} />}
          language={wordLanguage}
          pronunciation={entry?.pronunciation || wiktionary.ipa[0] || ''}
          loading={!entry || wiktionary.pending}
          audio={wiktionary.audio}
          wordId={entry?.id}
          speechText={!entry || wiktionary.pending ? undefined : shownWord}
        />
        {!!onListen && <ListenFromHere onPress={onListen} style={styles.listen} />}
      </View>
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.body} onLayout={(e) => setBodyHeight(e.nativeEvent.layout.height)}>
          {quiz ?? (
            <>
              <ActivityIndicator size="large" color={Colors.primary} style={styles.spinner} accessibilityLabel="Looking up the word" />
              <SkipButton onPress={onSkip} />
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  // Over the quiz, for the menu that drops from the header
  top: { backgroundColor: Colors.surface, zIndex: 10 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, zIndex: 10 },
  side: { flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexBasis: 0, minWidth: 'auto' },
  actions: { justifyContent: 'flex-end' },
  close: { padding: 4 },
  titleBox: { flexDirection: 'row', justifyContent: 'center', flexShrink: 1, minWidth: 0, marginHorizontal: 8 },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text, textAlign: 'center' },
  listen: { marginHorizontal: 16, marginTop: 8, marginBottom: 8 },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  spinner: { paddingVertical: 32 },
});
