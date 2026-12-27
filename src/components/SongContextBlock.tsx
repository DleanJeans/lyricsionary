import React, { useMemo } from 'react';
import { View, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import type { HighlightPart } from '../types';
import SelectableTranslation from './SelectableTranslation';
import { findWordOccurrences } from '../utils/wordOccurrences';
import ContextLyricLine from './ContextLyricLine';

interface SongContextBlockProps {
  context: string;
  word?: string;
  occurrence?: number;
  occurrenceCount?: number;
  onOccurrenceChange?: (value: number) => void;
  songName?: string;
  artistName?: string;
  translation?: string;
  /** The site icon of each line of the translation, when it has several translations */
  translationIcons?: (string | null)[];
  showSongName?: boolean;
  onTranslationSelect?: (parts: HighlightPart[], added?: boolean) => void;
  onTranslationMove?: (part: HighlightPart) => void;
  selectedTranslation?: string;
  selectedTranslationAt?: number;
  selectedHighlight?: HighlightPart[];
  /** The song's languages: the line is then drawn as in Learn, with colors, meanings, IPA and tappable words */
  languages?: string[];
  /** The line's song, so its words are in the languages, and use the contexts, Learn draws them with */
  song?: React.ComponentProps<typeof ContextLyricLine>['song'];
  onWordPress?: (word: string, occurrence: number) => void;
  /** The line is from a book, so it follows Book settings (LYR-226) */
  fromBook?: boolean;
}

export default function SongContextBlock({
  context,
  word,
  occurrence = 1,
  occurrenceCount,
  onOccurrenceChange,
  songName,
  artistName,
  translation,
  translationIcons,
  showSongName = true,
  onTranslationSelect,
  selectedTranslation,
  selectedTranslationAt,
  selectedHighlight,
  onTranslationMove,
  languages,
  song,
  onWordPress,
  fromBook,
}: SongContextBlockProps) {
  const ranges = useMemo(() => findWordOccurrences(context, word || ''), [context, word]);
  const computedOccurrenceCount = occurrenceCount ?? ranges.length;

  const renderHighlightedText = () => {
    if ((languages || song) && context) {
      return (
        <ContextLyricLine
          line={context}
          word={word}
          occurrence={occurrence}
          languages={languages}
          song={song}
          translation={translation}
          onWordPress={onWordPress}
          onOccurrencePress={onOccurrenceChange}
          fromBook={fromBook}
        />
      );
    }
    if (!word || !context) return <Text style={styles.contextText}>{context}</Text>;

    const parts: { text: string; isHighlight: boolean }[] = [];
    let lastIndex = 0;
    ranges.forEach(([start, end], i) => {
      if (start > lastIndex) {
        parts.push({ text: context.slice(lastIndex, start), isHighlight: false });
      }
      parts.push({ text: context.slice(start, end), isHighlight: i + 1 === occurrence });
      lastIndex = end;
    });

    if (lastIndex < context.length) {
      parts.push({ text: context.slice(lastIndex), isHighlight: false });
    }

    if (parts.length === 0) {
      return <Text style={styles.contextText}>{context}</Text>;
    }

    return (
      <Text style={styles.contextText}>
        {parts.map((part, i) =>
          part.isHighlight ? (
            <Text key={i} style={styles.contextUnderlined}>{part.text}</Text>
          ) : (
            <Text key={i}>{part.text}</Text>
          )
        )}
      </Text>
    );
  };

  const handleOccurrencePress = () => {
    if (!onOccurrenceChange) return;
    const next = occurrence >= computedOccurrenceCount ? 1 : occurrence + 1;
    onOccurrenceChange(next);
  };

  return (
    <View style={styles.container}>
      {showSongName && songName ? (
        <Text style={styles.songName}>{artistName ? `${songName} - ${artistName}` : songName}</Text>
      ) : null}
      <View style={styles.contextRow}>
        <View style={styles.contextTextWrapper}>
          {renderHighlightedText()}
        </View>
        {computedOccurrenceCount > 1 && onOccurrenceChange ? (
          <TouchableOpacity style={styles.occurrenceButton} onPress={handleOccurrencePress}>
            <Text style={styles.occurrenceText}>{occurrence}/{computedOccurrenceCount}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {translation ? (() => {
        // Each translation on its own line, with its site's icon at the start
        const rows = translation.split('\n');
        let offset = 0;
        return rows.map((row, i) => {
          const start = offset;
          offset += row.length + 1;
          const icon = translationIcons?.[i];
          const isInRow = (at: number) => at >= start && at <= start + row.length;
          const shift = (part: HighlightPart) => ({ ...part, at: part.at + start });
          const rowHighlight = selectedHighlight?.filter((part) => isInRow(part.at)).map((part) => ({ ...part, at: part.at - start }));
          const at = selectedHighlight?.[0]?.at ?? selectedTranslationAt;
          const inRow = at === undefined || isInRow(at);
          return (
            <View key={i} style={styles.translationRow}>
              {icon ? <Image source={{ uri: icon }} style={styles.translationIcon} /> : null}
              <View style={styles.translationRowText}>
                {onTranslationSelect ? (
                  <View style={styles.translationSelectable}>
                    <SelectableTranslation
                      translation={row}
                      onSelect={(parts, added) => onTranslationSelect(parts.map(shift), added)}
                      onMove={onTranslationMove && ((part) => onTranslationMove(shift(part)))}
                      highlight={rowHighlight?.length ? rowHighlight : undefined}
                      value={inRow ? selectedTranslation : undefined}
                      language={languages?.[0]}
                      valueAt={selectedTranslationAt !== undefined ? selectedTranslationAt - start : undefined}
                      style={styles.translationText}
                    />
                  </View>
                ) : (
                  <Text style={styles.translationText}>{row}</Text>
                )}
              </View>
            </View>
          );
        });
      })() : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },
  songName: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contextTextWrapper: {
    flex: 1,
  },
  contextText: {
    fontSize: 15,
    color: Colors.text,
    fontStyle: 'italic',
  },
  contextUnderlined: {
    textDecorationLine: 'underline',
    fontWeight: '600',
    fontStyle: 'normal',
  },
  occurrenceButton: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  occurrenceText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  translationText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  translationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  translationIcon: {
    width: 14,
    height: 14,
    borderRadius: 3,
    marginTop: 4,
  },
  translationRowText: {
    flex: 1,
  },
  translationSelectable: {
    marginTop: 2,
    marginHorizontal: -2,
  },
});