import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import { settingsStyles } from './SettingsControls';
import { getPreloadedWord } from '../utils/preloadedIpa';
import { shortMeaning, unsavedMeaningAbove } from '../utils/meaningDisplay';
import { shownDefinition } from '../utils/partOfSpeech';
import { bookLineIndex } from '../utils/books/place';
import type { PageWord } from '../utils/books/newWords';

/** What the Read screen's kept right panel shows with nothing opened in it (LYR-473): the page's new words */
export default function NewWordsPanel({
  words,
  language,
  translationOf,
  isPending,
  onPress,
}: {
  words: PageWord[];
  language: string | undefined;
  translationOf: (line: number) => string | undefined;
  isPending: (language: string | undefined, word: string) => boolean;
  onPress: (word: PageWord) => void;
}) {
  return (
    <View style={styles.fill}>
      <View style={settingsStyles.header}>
        <Text style={settingsStyles.title}>New words here</Text>
        <Text style={styles.count}>{`${words.length} on screen`}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {words.map((item) => {
          const definitions = getPreloadedWord(language, item.word)?.definitions;
          const first = definitions?.[0];
          const meaning =
            unsavedMeaningAbove(definitions, translationOf(bookLineIndex(item.paragraph, item.sentence))) ||
            (first ? shortMeaning(shownDefinition(first.text, first.partOfSpeech)) : isPending(language, item.word) ? 'Looking up' : '');
          return (
            <TouchableOpacity key={item.word} style={styles.row} onPress={() => onPress(item)} accessibilityRole="button" accessibilityLabel={`Open ${item.word}`}>
              <Text style={styles.word}>{item.word}</Text>
              <Text style={styles.meaning}>{meaning}</Text>
            </TouchableOpacity>
          );
        })}
        <Text style={styles.hint}>{words.length ? 'The list follows the text as you scroll. Tap a word to open it.' : 'No new words on screen.'}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  count: { fontSize: 14, color: Colors.textSecondary },
  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, padding: 12, borderRadius: 10, backgroundColor: Colors.surface },
  word: { fontSize: 15, fontWeight: '700', color: Colors.masterySeen },
  meaning: { flexShrink: 1, marginLeft: 'auto', textAlign: 'right', fontSize: 14, color: Colors.textSecondary },
  hint: { marginTop: 10, textAlign: 'center', fontSize: 13, color: Colors.textMuted },
});
