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

/**
 * What the Read screen's kept right panel shows with nothing opened in it (LYR-473): the page's new words.
 * Their meanings are blurred, to guess them: a tap on one shows it, a tap elsewhere on its row opens the word (LYR-509).
 */
export default function NewWordsPanel({
  words,
  language,
  translationOf,
  isPending,
  shown,
  onShow,
  onPress,
}: {
  words: PageWord[];
  language: string | undefined;
  translationOf: (line: number) => string | undefined;
  isPending: (language: string | undefined, word: string) => boolean;
  /** The words, lowercase, whose meaning was tapped into sight */
  shown: ReadonlySet<string>;
  onShow: (word: string) => void;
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
          const found =
            unsavedMeaningAbove(definitions, translationOf(bookLineIndex(item.paragraph, item.sentence))) ||
            (first ? shortMeaning(shownDefinition(first.text, first.partOfSpeech)) : '');
          const blurred = !!found && !shown.has(item.word.toLowerCase());
          return (
            <TouchableOpacity key={item.word} style={styles.row} onPress={() => onPress(item)} accessibilityRole="button" accessibilityLabel={`Open ${item.word}`}>
              <Text style={styles.word}>{item.word}</Text>
              {blurred ? (
                <TouchableOpacity style={styles.meaningSpot} onPress={() => onShow(item.word.toLowerCase())} accessibilityRole="button" accessibilityLabel={`Show the meaning of ${item.word}`}>
                  <Text style={[styles.meaning, styles.blurred]}>{found}</Text>
                </TouchableOpacity>
              ) : (
                <Text style={[styles.meaning, styles.meaningSpot]}>{found || (isPending(language, item.word) ? 'Looking up' : '')}</Text>
              )}
            </TouchableOpacity>
          );
        })}
        <Text style={styles.hint}>{words.length ? 'The list follows the text as you scroll. Tap a blurred meaning to show it, or the rest of its row to guess it.' : 'No new words on screen.'}</Text>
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
  meaningSpot: { flexShrink: 1, marginLeft: 'auto' },
  meaning: { textAlign: 'right', fontSize: 14, color: Colors.textSecondary },
  // As the reader blurs the version beside: works on every device, and nothing moves when it is shown
  blurred: { color: 'transparent', textShadowColor: 'rgba(160, 160, 184, 0.9)', textShadowRadius: 9, textShadowOffset: { width: 0, height: 0 }, userSelect: 'none' },
  hint: { marginTop: 10, textAlign: 'center', fontSize: 13, color: Colors.textMuted },
});
