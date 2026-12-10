import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { SavedMeaning, SuggestedMeaning } from '../utils/wordMeanings';

const SHORT_TYPES: Record<string, string> = {
  noun: 'n.',
  verb: 'v.',
  adjective: 'adj.',
  adverb: 'adv.',
  pronoun: 'pron.',
  preposition: 'prep.',
  conjunction: 'conj.',
  determiner: 'det.',
  interjection: 'interj.',
  numeral: 'num.',
  particle: 'part.',
  phrase: 'phr.',
};

interface WordMeaningsProps {
  saved: SavedMeaning[];
  suggested: SuggestedMeaning[];
  /** The saved meaning whose contexts are highlighted */
  selectedKey?: string;
  onSelect: (key: string | undefined) => void;
}

/**
 * Word Details' Meanings: solid pills for the meanings the contexts use (tap to highlight those
 * contexts), dashed pills for Wiktionary meanings no context uses yet
 */
export default function WordMeanings({ saved, suggested, selectedKey, onSelect }: WordMeaningsProps) {
  if (saved.length === 0 && suggested.length === 0) return null;
  // A type only tells meanings apart when the word has more than one
  const showTypes = new Set(suggested.map((s) => s.partOfSpeech).filter(Boolean)).size > 1;
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.label}>Meanings</Text>
        {suggested.length > 0 && <Text style={styles.hint}>dashed = from Wiktionary</Text>}
      </View>
      <View style={styles.pills}>
        {saved.map((meaning) => {
          const selected = meaning.key === selectedKey;
          return (
            <TouchableOpacity
              key={meaning.key}
              style={[styles.pill, styles.solid, selected && styles.selected]}
              onPress={() => onSelect(selected ? undefined : meaning.key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${meaning.text}, used in ${meaning.count} context${meaning.count === 1 ? '' : 's'}`}
            >
              <Text style={styles.solidText} numberOfLines={1}>
                {meaning.text}
              </Text>
              <View style={styles.count}>
                <Text style={styles.countText}>{meaning.count}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
        {suggested.map((meaning) => (
          <View
            key={`${meaning.partOfSpeech}-${meaning.text}`}
            style={[styles.pill, styles.dashed]}
            accessibilityLabel={`Wiktionary meaning: ${meaning.text}`}
          >
            <Text style={styles.dashedText} numberOfLines={1}>
              {meaning.text}
            </Text>
            {showTypes && meaning.partOfSpeech && SHORT_TYPES[meaning.partOfSpeech] ? (
              <Text style={styles.type}>{SHORT_TYPES[meaning.partOfSpeech]}</Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  hint: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  solid: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  selected: {
    borderColor: Colors.primaryLight,
    shadowColor: Colors.primaryLight,
    shadowOpacity: 0.6,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  solidText: {
    flexShrink: 1,
    color: Colors.white,
    fontSize: 14,
    fontWeight: '500',
  },
  count: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 9,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  countText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  dashed: {
    borderStyle: 'dashed',
    borderColor: Colors.textMuted,
  },
  dashedText: {
    flexShrink: 1,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  type: {
    color: Colors.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
  },
});
