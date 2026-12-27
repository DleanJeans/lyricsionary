import { Ionicons } from '@expo/vector-icons';
import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { openSongAtLine } from '../navigation/navigationRef';
import { useStore } from '../store/useStore';
import type { Song, WordContext, WordEntry } from '../types';
import { otherSongLines } from '../utils/reviewQuiz';
import { findMeaningHighlight, matchSavedMeaning, pickDefinition } from '../utils/definitionHighlight';
import { useSynonyms } from '../utils/meaningSynonyms';
import type { WiktionaryDefinition } from '../utils/wiktionary';
import { lineWordsOf } from '../utils/lineWords';
import { lineTranslation } from '../utils/wordOfTheDay';
import MarqueeRow from './MarqueeRow';
import SelectableTranslation from './SelectableTranslation';
import ContextLyricLine from './ContextLyricLine';
import { Text } from './Text';
import { FIRST_CARDS, moreCards, savedContextsKey } from '../utils/lookupOpen';

export interface UnsavedLine {
  line: string;
  songId: string;
  songName: string;
  translation?: string;
  definition?: string;
}

export interface UnsavedContext {
  key: string;
  song: Song;
  line: string;
  translation?: string;
  /** The meaning the translation seems to use */
  guess?: string;
}

/**
 * The word's sentences in other songs of its language that aren't saved as contexts, with the
 * meaning each translation seems to use
 */
export function useUnsavedContexts(
  word: string | undefined,
  language: string | undefined,
  /** What's saved or being edited as the word's contexts, whose songs and lines are left out */
  savedContexts: Pick<WordContext, 'context' | 'songId' | 'definition' | 'partOfSpeech'>[],
  /** Wiktionary's meanings for the word, to guess which one each translation is using */
  suggestions: WiktionaryDefinition[] = [],
  /** Out of sight (another tab is open): a change to the same word is looked for after what's on screen is drawn */
  hidden = false
): UnsavedContext[] {
  const songs = useStore((s) => s.songs);
  const words = useStore((s) => lineWordsOf(s.words));
  // Looked for again only when the saved lines or meanings change, not on each edit of the word's contexts (every
  // letter typed in a meaning read every song's lines again)
  const contextsKey = savedContextsKey(savedContexts);
  const knownKey = savedContexts.map((c) => `${c.definition ?? ''}\u0001${c.partOfSpeech ?? ''}`).join('\u0000');
  const current = useMemo(
    () => ({ word, language, contextsKey, savedContexts, suggestions }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [word, language, contextsKey, knownKey, suggestions],
  );
  const later = useDeferredValue(current);
  const asked = hidden && later.word === word && later.language === language ? later : current;
  const lines = useMemo(
    () =>
      asked.word && asked.language
        ? otherSongLines({ word: asked.word, language: asked.language, contexts: asked.savedContexts } as unknown as WordEntry, songs, words)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [asked.word, asked.language, asked.contextsKey, songs, words],
  );
  // A sentence whose translation has none of the meanings is looked for with their synonyms too (LYR-561)
  const meanings = useMemo(
    () => [...asked.savedContexts.flatMap((c) => (c.definition ? [{ text: c.definition, partOfSpeech: c.partOfSpeech }] : [])), ...asked.suggestions],
    [asked],
  );
  const unmatched = useMemo(
    () =>
      !hidden && lines.some(({ song, line }) => {
        const full = song as Song;
        const translation = full.originalLyrics && full.translations ? lineTranslation(full, line) : null;
        return !!translation && meanings.length > 0 && !findMeaningHighlight(translation, meanings.map((m) => m.text));
      }),
    [lines, meanings, hidden],
  );
  const synonyms = useSynonyms(meanings, asked.language, unmatched);
  return useMemo(() => {
    if (!lines.length) return [];
    const known = [
      ...asked.savedContexts.filter((c) => c.definition).map((c) => ({ text: c.definition!, partOfSpeech: c.partOfSpeech ?? '' })),
      ...asked.suggestions,
    ] as WiktionaryDefinition[];
    // A meaning many sentences were saved with is looked for once per line, not once per sentence
    const saved = [...new Map(asked.savedContexts.map((c) => [c.definition, c])).values()];
    return lines.map(({ song, line }) => {
      const full = song as Song;
      const translation = (full.originalLyrics && full.translations ? lineTranslation(full, line) : null) ?? undefined;
      const guess = translation
        ? matchSavedMeaning(saved, translation)?.definition ?? pickDefinition(known, translation, synonyms) ?? undefined
        : undefined;
      return { key: `${song.id}:${line}`, song: full, line, translation, guess };
    });
  }, [lines, asked, synonyms]);
}

/**
 * The word's unsaved sentences in other songs as see-through dashed cards with a Save this
 * sentence button
 */
export default function UnsavedContextCards({
  word,
  contexts,
  highlightedKey,
  cardRef,
  onSave,
}: {
  word: string;
  contexts: UnsavedContext[];
  /** A card picked from the Meanings section, outlined */
  highlightedKey?: string;
  /** Each card's view, to scroll to it */
  cardRef?: (key: string, view: View | null) => void;
  onSave: (line: UnsavedLine) => void;
}) {
  // A common word is in many lines: the first few cards draw with the page and the rest a few more each
  // frame after, so opening the word doesn't wait for all of them (that took seconds on a phone)
  const [drawnFor, setDrawnFor] = useState({ word, count: FIRST_CARDS });
  // Another word starts again with its first few
  const shown = drawnFor.word === word ? drawnFor.count : FIRST_CARDS;
  // A meaning picked further down draws the cards down to its sentence, to scroll to it
  const highlightedAt = highlightedKey ? contexts.findIndex((c) => c.key === highlightedKey) : -1;
  const drawn = Math.min(contexts.length, Math.max(shown, highlightedAt + 1));
  useEffect(() => {
    if (drawn >= contexts.length) return;
    const frame = requestAnimationFrame(() => setDrawnFor({ word, count: moreCards(drawn, contexts.length) }));
    return () => cancelAnimationFrame(frame);
  }, [word, drawn, contexts.length]);
  // The page's own functions change every time it draws; the cards keep theirs, so they aren't drawn again
  const cardRefRef = useRef(cardRef);
  cardRefRef.current = cardRef;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const setCardRef = useCallback((key: string, view: View | null) => cardRefRef.current?.(key, view), []);
  const save = useCallback((line: UnsavedLine) => onSaveRef.current(line), []);
  if (!contexts.length) return null;
  return (
    <View>
      <Text style={styles.label}>Also in your songs · not saved</Text>
      {contexts.slice(0, drawn).map((context) => (
        <UnsavedCard
          key={context.key}
          context={context}
          word={word}
          highlighted={context.key === highlightedKey}
          cardRef={cardRef ? setCardRef : undefined}
          onSave={save}
        />
      ))}
    </View>
  );
}

type UnsavedCardProps = {
  context: UnsavedContext;
  word: string;
  highlighted: boolean;
  cardRef?: (key: string, view: View | null) => void;
  onSave: (line: UnsavedLine) => void;
};

/** The sentences are looked for again when the word's contexts change, mostly finding the same ones */
const sameCard = ({ context: a, ...x }: UnsavedCardProps, { context: b, ...y }: UnsavedCardProps) =>
  a.key === b.key && a.song === b.song && a.translation === b.translation && a.guess === b.guess &&
  x.word === y.word && x.highlighted === y.highlighted && x.cardRef === y.cardRef && x.onSave === y.onSave;

const UnsavedCard = memo(function UnsavedCard({
  context: { key, song: full, line, translation, guess },
  word,
  highlighted,
  cardRef,
  onSave,
}: UnsavedCardProps) {
  const name = full.songName || 'Untitled';
  return (
    <View
      ref={cardRef ? (view) => cardRef(key, view) : undefined}
      collapsable={false}
      style={[styles.card, highlighted && styles.cardHighlighted]}
    >
      <View style={styles.header}>
        <Ionicons name="musical-notes" size={14} color={Colors.primaryLight} />
        <MarqueeRow>
          <Text style={styles.title}>{name}</Text>
          {full.artistName ? <Text style={styles.artist}>· {full.artistName}</Text> : null}
        </MarqueeRow>
        <Text style={styles.tag}>Unsaved</Text>
        <TouchableOpacity
          hitSlop={8}
          onPress={() => openSongAtLine(full.id, { word, line })}
          accessibilityRole="button"
          accessibilityLabel={`Open ${name} at this line`}
        >
          <Ionicons name="open-outline" size={18} color={Colors.primaryLight} />
        </TouchableOpacity>
      </View>
      <View style={styles.body}>
        <ContextLyricLine line={line} word={word} languages={full.originalLanguages} />
        {translation ? (
          // Highlights the meaning that fits, even when it's only a guess; not tappable until saved
          <View pointerEvents="none">
            <SelectableTranslation translation={translation} onSelect={() => {}} value={guess} language={full.originalLanguages?.[0]} style={styles.translation} />
          </View>
        ) : null}
      </View>
      <TouchableOpacity
        style={styles.save}
        onPress={() => onSave({ line, songId: full.id, songName: name, translation, definition: guess })}
        accessibilityRole="button"
        accessibilityLabel="Save this sentence"
      >
        <Ionicons name="bookmark-outline" size={16} color={Colors.primaryLight} />
        <Text style={styles.saveText}>Save this sentence</Text>
      </TouchableOpacity>
    </View>
  );
}, sameCard);

const styles = StyleSheet.create({
  label: { ...ui.sectionLabel, marginTop: 10, marginBottom: 8, marginLeft: 2 },
  card: {
    backgroundColor: 'rgba(26, 26, 46, 0.35)',
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#4a4a6a',
    overflow: 'hidden',
    marginBottom: 12,
  },
  cardHighlighted: {
    borderStyle: 'solid',
    borderWidth: 2,
    borderColor: Colors.primaryLight,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: 'rgba(37, 37, 61, 0.35)' },
  title: { fontSize: 13, fontWeight: '600', color: Colors.text },
  artist: { fontSize: 13, color: Colors.textSecondary },
  tag: { marginLeft: 'auto', fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase', color: Colors.textMuted },
  body: { paddingHorizontal: 12, paddingTop: 10, gap: 4, opacity: 0.85 },
  translation: { fontSize: 14, fontStyle: 'italic', color: Colors.textSecondary },
  save: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    margin: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
  },
  saveText: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
});
