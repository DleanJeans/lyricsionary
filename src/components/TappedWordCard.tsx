import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import WordCard from './WordCard';
import NewWordCard from './NewWordCard';
import WordTransformButtons from './WordTransformButtons';
import { useStore } from '../store/useStore';
import { clearAutoSaved } from '../utils/autoSavedWord';
import type { BookRef, WordEntry } from '../types';

interface TappedWordCardProps {
  /** The tapped word */
  word: string;
  /** Its saved entry, or null while it isn't saved (then the new word card shows) */
  entry: WordEntry | null;
  /** The song the word was tapped in (Learn), or the book place (the reader) */
  song?: { id: string; songName: string; artistName: string };
  book?: BookRef;
  lyricsLine?: string;
  translationLine?: string;
  originalLanguages?: string[];
  occurrence?: number;
  /** The language the word is ignored in */
  ignoreLanguage: string;
  isWide?: boolean;
  onClose: () => void;
  /** The word was removed from its card: the screen offers it back with Undo, and lets go of the word */
  onRemoved: (entry: WordEntry) => void;
  /** The word was lowercased and kept: the screen selects the kept one */
  onLowercased: (entry: WordEntry) => void;
  /** Learn: the song's other lines with the word, in the card's top row */
  stepper?: React.ReactNode;
  /** Learn: a quiz on the word's meaning under it */
  quiz?: React.ReactNode;
  quizPending?: boolean;
  quizAnswered?: boolean;
  justSaved?: boolean;
  /** Its meaning and IPA are still being fetched from Wiktionary */
  loading?: boolean;
  /** The reader: the voice starts at the word's sentence (LYR-419) */
  onListen?: () => void;
}

/**
 * The card of a tapped word in the sheet over the bottom of Learn (a song) and of the reader (a book), so the
 * two always show the same: the saved word's card with its level, remove, ignore and lowercase actions and
 * Look up button, or the new word's card.
 */
export default function TappedWordCard({
  word,
  entry,
  song,
  book,
  lyricsLine,
  translationLine,
  originalLanguages,
  occurrence,
  ignoreLanguage,
  isWide = false,
  onClose,
  onRemoved,
  onLowercased,
  stepper,
  quiz,
  quizPending,
  quizAnswered,
  justSaved,
  loading,
  onListen,
}: TappedWordCardProps) {
  const deleteWord = useStore((s) => s.deleteWord);
  const toggleIgnoredWord = useStore((s) => s.toggleIgnoredWord);
  const lowercaseWord = useStore((s) => s.lowercaseWord);
  // Skill bars opened on the new word card stay open on the saved word's card that takes its place
  const skillsOpenFor = useRef<string | null>(null);
  useEffect(() => () => void (skillsOpenFor.current = null), [word]);

  if (!entry) {
    return (
      <NewWordCard
        word={word}
        songId={song?.id}
        songName={song?.songName}
        artistName={song?.artistName}
        book={book}
        lyricsLine={lyricsLine}
        translationLine={translationLine}
        originalLanguages={originalLanguages}
        onClose={onClose}
        isWide={isWide}
        occurrence={occurrence}
        loading={loading}
        inSheet={!isWide}
        onListen={onListen}
        onLevelOpenChange={(open) => (skillsOpenFor.current = open ? word : null)}
      />
    );
  }

  return (
    <View style={[styles.wordCardContainer, !isWide && styles.wordCardInSheet]}>
      <WordCard
        inSheet={!isWide}
        item={entry}
        showDelete={false}
        showClose={true}
        onClose={onClose}
        onRemove={(item) => {
          // Closed first, so the word isn't saved again as a new word being tapped
          onRemoved(item);
          void deleteWord(item.id);
        }}
        onIgnore={(item) => {
          // Ignored first, so the word isn't saved again while it stays selected; its card then
          // shows it as ignored, with the button to unignore it, so no toast covers it
          void toggleIgnoredWord(item.word, ignoreLanguage);
          void deleteWord(item.id);
          clearAutoSaved();
        }}
        onLowercase={async (item) => {
          const kept = await lowercaseWord(item.id);
          if (kept) onLowercased(kept);
        }}
        stepper={stepper}
        source="Learn"
        songId={song?.id}
        songName={song?.songName}
        artistName={song?.artistName}
        book={book}
        lyricsLine={lyricsLine}
        translationLine={translationLine}
        originalLanguages={originalLanguages}
        occurrence={occurrence}
        quiz={quiz}
        quizPending={quizPending}
        quizAnswered={quizAnswered}
        justSaved={justSaved}
        onListen={onListen}
        levelOpen={skillsOpenFor.current === word}
      />
      {/* Kept for a saved word with an apostrophe (l'envers), to look up and save the part after it.
          The card itself shows them for a word with a space or hyphen too */}
      {/['’‘]/.test(entry.word) && !/[\s-]/.test(entry.word.trim().replace(/^-+|-+$/g, '')) && (
        <View style={styles.savedAlsoLookUp}>
          <WordTransformButtons
            word={entry.word}
            songId={song?.id}
            songName={song?.songName}
            artistName={song?.artistName}
            book={book}
            lyricsLine={lyricsLine}
            translationLine={translationLine}
            originalLanguages={originalLanguages}
            source="Learn"
            occurrence={occurrence}
            hideOriginalWord
            compact
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wordCardContainer: {
    marginHorizontal: 16,
  },
  // The sheet is the card's box, so the card takes its full width
  wordCardInSheet: {
    marginHorizontal: 0,
  },
  savedAlsoLookUp: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
});
