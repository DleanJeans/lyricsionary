import React, { useMemo, useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text, TextInput } from './Text'
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { emojisByCategory } from 'rn-emoji-keyboard';
import { Colors, Radius, ui } from '../constants/theme';
import MarqueeRow from './MarqueeRow';
import SongContextBlock from './SongContextBlock';
import LineNote from './LineNote';
import type { BookPlace, Song } from '../types';
import { peekParams } from '../utils/books/peek';
import { holdReviewForLook } from '../navigation/reviewResume';
import { getLineNote } from '../utils/lineNotes';
import SelectableTranslation from './SelectableTranslation';
import type { WiktionaryDefinition } from '../utils/wiktionary';
import { suggestEmoji } from '../utils/emojiSuggestion';
import { findPartOfSpeech, PARTS_OF_SPEECH, shownDefinition, typedOver, type PartOfSpeech } from '../utils/partOfSpeech';

interface WordSenseCardProps {
  context: string;
  onContextChange: (value: string) => void;
  emoji: string;
  onEmojiPress: () => void;
  onEmojiChange?: (value: string) => void;
  ipa: string;
  onIpaChange: (value: string) => void;
  ipaPlaceholder: string;
  /** The word's IPAs: with more than one, tapping the IPA picks which one this line uses */
  wordIpas?: string[];
  definition: string;
  // `at` is where the definition was picked in the translation, when it was picked there
  /** `partOfSpeech` is the type that stays with it; without one the type is found again */
  onDefinitionChange: (value: string, at?: number, partOfSpeech?: PartOfSpeech) => void;
  definitionAt?: number;
  definitionSuggestions?: WiktionaryDefinition[];
  partOfSpeech?: PartOfSpeech;
  onPartOfSpeechChange?: (value: PartOfSpeech) => void;
  /** The meaning is left off the lyrics in Learn, but quizzes still ask it */
  hideAbove?: boolean;
  onHideAboveChange?: (value: boolean) => void;
  onRemove?: () => void;
  onUndoRemove?: () => void;
  word?: string;
  occurrence?: number;
  onOccurrenceChange?: (value: number) => void;
  translation?: string;
  translationIcons?: (string | null)[];
  fromSong?: boolean;
  songName?: string;
  artistName?: string;
  isNew?: boolean;
  isRemoved?: boolean;
  /** The song the line is from, shown at the top of the card */
  songTitle?: string;
  songArtist?: string;
  /** The line is from a book: its header shows a book icon */
  fromBook?: boolean;
  /** The book and place a book context is from: tapping its header opens the reader there */
  bookLink?: { bookId: string; at: BookPlace };
  /** The context's book was deleted */
  bookDeleted?: boolean;
  /** A book context's chapter, shown under its sentence */
  chapterTitle?: string;
  /** The song the line is from, to keep a note on the line there */
  song?: Song;
  /** Folded, the card shows only its line, translation and meaning; tap it to open it */
  expanded?: boolean;
  onExpand?: () => void;
  /** Folds the open card, with the arrow in its bottom right corner (LYR-426) */
  onCollapse?: () => void;
  /** The language of the word, for the line's colors and IPA when its song isn't known */
  language?: string;
  /** Another word of the line was tapped, to look it up */
  onWordPress?: (word: string, occurrence: number, songId?: string) => void;
  /** Opens the word's Google tab asking what it means in this line */
  onExplain?: (line: string) => void;
  /** Translates the line in DeepL and keeps the translation on the context (LYR-224) */
  onTranslate?: (line: string) => void;
  translating?: boolean;
  /** Removes a DeepL translation made by the button */
  onDeleteTranslation?: () => void;
  /** A book read with a version beside it (LYR-237): where the translation came from, e.g. "From The Trial, matched" */
  besideNote?: string;
  /** No sentence of the version beside was matched to this one */
  besideMissing?: string;
  /** Opens the list of the version's sentences, to pick the one that says this */
  onPickSentence?: () => void;
}

export default function WordSenseCard({
  context,
  onContextChange,
  emoji,
  onEmojiPress,
  onEmojiChange,
  ipa,
  onIpaChange,
  ipaPlaceholder,
  wordIpas,
  definition,
  onDefinitionChange,
  definitionAt,
  definitionSuggestions,
  partOfSpeech,
  onPartOfSpeechChange,
  hideAbove = false,
  onHideAboveChange,
  onRemove,
  onUndoRemove,
  word,
  occurrence = 1,
  onOccurrenceChange,
  translation,
  translationIcons,
  fromSong = false,
  songName,
  artistName,
  isNew = false,
  isRemoved = false,
  songTitle,
  songArtist,
  fromBook,
  bookLink,
  bookDeleted = false,
  chapterTitle,
  song,
  expanded = true,
  onExpand,
  onCollapse,
  language,
  onWordPress,
  onExplain,
  onTranslate,
  translating = false,
  onDeleteTranslation,
  besideNote,
  besideMissing,
  onPickSentence,
}: WordSenseCardProps) {
  const lineLanguages = useMemo(
    () => (song?.originalLanguages?.length ? song.originalLanguages : language ? [language] : undefined),
    [song?.originalLanguages, language]
  );
  const canLowercase = !isRemoved && definition !== definition.toLowerCase();
  const [choosingType, setChoosingType] = useState(false);
  const [editingIpa, setEditingIpa] = useState(false);
  const [choosingIpa, setChoosingIpa] = useState(false);
  const bareIpa = (s: string) => s.replace(/[/[\]]/g, '').trim();
  const pickableIpas = (wordIpas ?? []).length > 1 ? wordIpas! : [];
  // The word's IPA this line uses: its own when it has one, else the word's first
  const pickedIpa = ipa ? pickableIpas.find((option) => bareIpa(option) === bareIpa(ipa)) : pickableIpas[0];
  // Shown faded until tapped to keep it
  const suggestedEmoji = useMemo(
    () => (!emoji && onEmojiChange && !isRemoved ? suggestEmoji(definition, emojisByCategory) : null),
    [emoji, onEmojiChange, isRemoved, definition]
  );
  // The chosen type, otherwise the one saving would find from the definition
  const shownType = partOfSpeech ?? findPartOfSpeech(definition, definitionSuggestions ?? []);
  const shown = shownDefinition(definition, shownType);

  const open = expanded || isRemoved;
  // The line's note lives on the song, so it shows on every word's card for this line and under it in Learn
  const noteSong = fromSong && context.trim() && !isRemoved ? song : undefined;
  const lineNote = noteSong ? getLineNote(noteSong.lineNotes, context) : undefined;
  const containerStyle = [
    styles.container,
    isNew && !isRemoved && styles.containerNew,
    open && !isRemoved && onExpand && styles.containerOpen,
    isRemoved && styles.containerRemoved,
  ];

  const navigation = useNavigation<any>();
  // Tapping the title opens the song in Learn, at this card's line
  const openSong =
    song?.id && songTitle && !isRemoved
      ? () =>
          navigation.navigate('Learn', {
            songId: song.id,
            ...(context.trim() ? { focus: { word, line: context, occurrence } } : {}),
          })
      : undefined;
  // A book's title opens its reader at the sentence, without moving the reading place there
  const openBook =
    bookLink && !isRemoved
      ? () => {
          // A review waiting for this page to close mustn't come back over the reader
          holdReviewForLook();
          navigation.navigate('Read', peekParams(bookLink.bookId, bookLink.at, navigation.getState(), Date.now()));
        }
      : undefined;
  const openSource = openSong ?? openBook;
  const Header: any = openSource ? TouchableOpacity : View;
  const header = (
    <Header
      style={styles.header}
      {...(openSource ? { onPress: openSource, accessibilityRole: 'button', accessibilityLabel: openSong ? `Open ${songTitle} in Learn` : `Open ${songTitle} at this sentence` } : {})}
    >
      <Ionicons name={fromBook ? 'book' : 'musical-notes'} size={14} color={songTitle ? Colors.primaryLight : Colors.textMuted} />
      <MarqueeRow>
        {songTitle ? (
          <>
            <Text style={styles.headerTitle}>{songTitle}</Text>
            {songArtist ? <Text style={styles.headerArtist}>· {songArtist}</Text> : null}
          </>
        ) : (
          <Text style={styles.headerArtist}>Not from a song</Text>
        )}
      </MarqueeRow>
      {openSource ? <Ionicons name="chevron-forward" size={14} color={Colors.textMuted} /> : null}
      {bookDeleted && (
        <View style={styles.deletedTag}>
          <Text style={styles.deletedTagText}>DELETED</Text>
        </View>
      )}
      {isNew && !isRemoved && (
        <View style={styles.newTag}>
          <Text style={styles.newTagText}>new</Text>
        </View>
      )}
      {onRemove && (
        <TouchableOpacity
          onPress={onRemove}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Remove context"
        >
          <Ionicons name="close" size={18} color={Colors.textMuted} />
        </TouchableOpacity>
      )}
    </Header>
  );

  // In the same corner open and folded
  const toggle = open ? onCollapse : onExpand;
  const arrow =
    toggle && !isRemoved ? (
      <TouchableOpacity
        style={styles.arrow}
        onPress={toggle}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Collapse context' : 'Expand context'}
        accessibilityState={{ expanded: open }}
      >
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.primaryLight} />
      </TouchableOpacity>
    ) : null;
  const line = context.trim();
  const hasActions = !isRemoved && !!((onExplain && word && line) || (onTranslate && line) || (translation && onDeleteTranslation) || (onPickSentence && line));

  if (!open) {
    return (
      <View style={containerStyle}>
        {header}
        <TouchableOpacity
          style={styles.body}
          onPress={onExpand}
          accessibilityRole="button"
          accessibilityLabel={`Edit context: ${shown || context}`}
        >
          {fromSong && context ? (
            <SongContextBlock context={context} word={word} occurrence={occurrence} translation={translation} translationIcons={translationIcons} showSongName={false} languages={lineLanguages} song={song} fromBook={fromBook} />
          ) : (
            <>
              {context ? <Text style={styles.foldedContext}>{context}</Text> : null}
              {translation ? <Text style={styles.translationText}>{translation}</Text> : null}
            </>
          )}
          <View style={styles.foldedSummary}>
            {emoji ? <Text style={styles.foldedEmoji}>{emoji}</Text> : null}
            <Text style={[styles.foldedDefinition, !definition && styles.foldedDefinitionEmpty]}>
              {shown || 'No definition yet'}
            </Text>
            {shownType ? <Text style={styles.foldedType}>{shownType}</Text> : null}
          </View>
          {lineNote ? (
            <View style={styles.foldedNote}>
              <Ionicons name="chatbox-ellipses-outline" size={13} color={Colors.primaryLight} />
              <Text style={styles.foldedNoteText} numberOfLines={2}>{lineNote}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
        {arrow}
      </View>
    );
  }

  return (
    <View style={containerStyle}>
      {header}
      <View style={[styles.body, arrow && !hasActions && styles.bodyOverArrow]}>
      <View style={styles.field}>
        {fromSong && context ? (
          <View style={styles.contextDisplay}>
            <SongContextBlock
              context={context}
              word={word}
              occurrence={occurrence}
              onOccurrenceChange={onOccurrenceChange}
              songName={songName}
              artistName={artistName}
              translation={translation}
              translationIcons={translationIcons}
              showSongName={false}
              languages={lineLanguages}
              song={song}
              fromBook={fromBook}
              onWordPress={isRemoved || !onWordPress ? undefined : (tapped, tappedOccurrence) => onWordPress(tapped, tappedOccurrence, song?.id)}
              onTranslationSelect={isRemoved ? undefined : onDefinitionChange}
              selectedTranslation={definition}
              selectedTranslationAt={definitionAt}
            />
            {besideNote && translation ? (
              <View style={styles.besideNote}>
                <Ionicons name="book-outline" size={13} color={Colors.primaryLight} />
                <Text style={styles.besideNoteText}>{besideNote}</Text>
              </View>
            ) : null}
            {besideMissing && !translation ? (
              <View style={styles.besideMissing}>
                <Ionicons name="alert-circle-outline" size={16} color={Colors.warning} />
                <Text style={styles.besideMissingText}>{besideMissing}</Text>
              </View>
            ) : null}
            {chapterTitle ? <Text style={styles.chapterText}>{chapterTitle}</Text> : null}
          </View>
        ) : (
          <TextInput
            style={styles.fieldInput}
            value={context}
            onChangeText={onContextChange}
            placeholder="Context"
            placeholderTextColor={Colors.textMuted}
          />
        )}
        {!fromSong && translation ? (
          isRemoved ? (
            <Text style={styles.translationText}>{translation}</Text>
          ) : (
            <View style={styles.translationSelectable}>
              <SelectableTranslation
                translation={translation}
                onSelect={onDefinitionChange}
                value={definition}
                valueAt={definitionAt}
                style={styles.translationText}
              />
            </View>
          )
        ) : null}
      </View>
      <View style={styles.contextRow}>
        {suggestedEmoji ? (
          <TouchableOpacity
            style={styles.emojiButton}
            onPress={() => onEmojiChange?.(suggestedEmoji)}
            onLongPress={onEmojiPress}
            accessibilityRole="button"
            accessibilityLabel={`Use suggested emoji ${suggestedEmoji}`}
            accessibilityHint="Long press to choose another emoji"
          >
            <Text style={[styles.emojiButtonText, styles.emojiSuggested]}>{suggestedEmoji}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.emojiButton} onPress={onEmojiPress} accessibilityRole="button" accessibilityLabel="Choose emoji">
            {emoji ? (
              <Text style={styles.emojiButtonText}>{emoji}</Text>
            ) : (
              <Ionicons name="happy-outline" size={20} color={Colors.textMuted} />
            )}
          </TouchableOpacity>
        )}
        <View style={styles.contextDefinitionField}>
          <TextInput
            style={[styles.rowInput, canLowercase && styles.fieldInputWithButton]}
            value={shown}
            onChangeText={(typed) => {
              const next = typedOver(typed, definition, shownType, definitionSuggestions);
              onDefinitionChange(next.definition, undefined, next.partOfSpeech);
            }}
            placeholder="Definition"
            numberOfLines={1}
            placeholderTextColor={Colors.textMuted}
          />
          {canLowercase && (
            <TouchableOpacity
              style={styles.lowercaseButton}
              onPress={() => onDefinitionChange(definition.toLowerCase())}
              accessibilityLabel="Make definition lowercase"
            >
              <Text style={styles.lowercaseButtonText}>aa</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      {!isRemoved ? (
        <View style={styles.typeRow}>
          {onPartOfSpeechChange && definition.trim() !== '' && (
            <TouchableOpacity
              style={[styles.typeChip, !shownType && styles.typeChipUnset]}
              onPress={() => setChoosingType((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={shownType ? `Word type: ${shownType}` : 'Set word type'}
              accessibilityState={{ expanded: choosingType }}
            >
              <Text style={[styles.typeChipText, !shownType && styles.typeChipTextUnset]}>{shownType ?? 'set type'}</Text>
              <Ionicons name={choosingType ? 'chevron-up' : 'chevron-down'} size={10} color={shownType ? Colors.textSecondary : Colors.primary} />
            </TouchableOpacity>
          )}
          {onPartOfSpeechChange && choosingType && PARTS_OF_SPEECH.filter((type) => type !== shownType).map((type) => (
            <TouchableOpacity
              key={type}
              style={styles.typeChip}
              onPress={() => {
                setChoosingType(false);
                onPartOfSpeechChange(type);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Make it a ${type}`}
            >
              <Text style={styles.typeChipText}>{type}</Text>
            </TouchableOpacity>
          ))}
          {onHideAboveChange && definition.trim() !== '' && (
            <TouchableOpacity
              style={[styles.typeChip, hideAbove && styles.typeChipUnset]}
              onPress={() => onHideAboveChange(!hideAbove)}
              accessibilityRole="button"
              accessibilityLabel={hideAbove ? 'Meaning hidden above the lyrics' : 'Meaning shown above the lyrics'}
              accessibilityHint="Hidden meanings are still used in quizzes"
              accessibilityState={{ checked: !hideAbove }}
            >
              <Ionicons name={hideAbove ? 'eye-off-outline' : 'eye-outline'} size={12} color={hideAbove ? Colors.primary : Colors.textSecondary} />
              <Text style={[styles.typeChipText, hideAbove && styles.typeChipTextUnset]}>{hideAbove ? 'hidden above' : 'above'}</Text>
            </TouchableOpacity>
          )}
          {editingIpa ? (
            <TextInput
              style={[styles.typeChip, styles.ipaInput]}
              value={ipa}
              onChangeText={onIpaChange}
              placeholder={ipaPlaceholder}
              placeholderTextColor={Colors.textMuted}
              numberOfLines={1}
              autoFocus
              onBlur={() => setEditingIpa(false)}
              onSubmitEditing={() => setEditingIpa(false)}
            />
          ) : pickableIpas.length > 0 ? (
            <>
              {/* The word has several IPAs: tap to pick the one this line is sung with */}
              <TouchableOpacity
                style={[styles.typeChip, choosingIpa && styles.ipaChipPicked]}
                onPress={() => setChoosingIpa((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={`IPA for this line: ${ipa || pickableIpas[0]}`}
                accessibilityState={{ expanded: choosingIpa }}
              >
                <Text style={[styles.typeChipText, !ipa && styles.ipaChipTextDefault]}>{ipa || pickableIpas[0]}</Text>
                <Ionicons name={choosingIpa ? 'chevron-up' : 'chevron-down'} size={10} color={Colors.textSecondary} />
              </TouchableOpacity>
              {choosingIpa && pickableIpas.filter((option) => option !== pickedIpa).map((option) => (
                <TouchableOpacity
                  key={option}
                  style={styles.typeChip}
                  onPress={() => {
                    setChoosingIpa(false);
                    onIpaChange(option);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Use IPA ${option} for this line`}
                >
                  <Text style={styles.typeChipText}>{option}</Text>
                </TouchableOpacity>
              ))}
              {choosingIpa && (
                <TouchableOpacity
                  style={[styles.typeChip, styles.ipaChipUnset]}
                  onPress={() => {
                    setChoosingIpa(false);
                    setEditingIpa(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Type another IPA for this line"
                >
                  <Ionicons name="pencil" size={10} color={Colors.primary} />
                  <Text style={[styles.typeChipText, styles.typeChipTextUnset]}>other</Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            <TouchableOpacity
              style={[styles.typeChip, !ipa && styles.ipaChipUnset]}
              onPress={() => setEditingIpa(true)}
              accessibilityRole="button"
              accessibilityLabel={ipa ? `IPA: ${ipa}` : 'Add IPA'}
            >
              <Text style={styles.typeChipText}>{ipa || '+ IPA'}</Text>
            </TouchableOpacity>
          )}
          {noteSong ? <LineNote key={context} song={noteSong} line={context} style={styles.lineNote} /> : null}
        </View>
      ) : ipa ? (
        <View style={styles.typeRow}>
          <View style={styles.typeChip}>
            <Text style={styles.typeChipText}>{ipa}</Text>
          </View>
        </View>
      ) : null}
      {isRemoved && noteSong ? <LineNote key={context} song={noteSong} line={context} style={styles.lineNote} /> : null}
      {!isRemoved && definitionSuggestions && definitionSuggestions.some((s) => (s.description ?? s.text) !== definition) && (
        <Text style={styles.suggestionsLabel}>Wiktionary</Text>
      )}
      {!isRemoved && definitionSuggestions && definitionSuggestions.length > 0 && (
        <View style={styles.suggestionsRow}>
          {definitionSuggestions
            .filter((suggestion) => (suggestion.description ?? suggestion.text) !== definition)
            .map((suggestion) => (
              <TouchableOpacity
                key={`${suggestion.partOfSpeech}-${suggestion.description ?? suggestion.text}`}
                style={styles.suggestionButton}
                onPress={() => onDefinitionChange(suggestion.text)}
                accessibilityLabel={`Use definition: ${shownDefinition(suggestion.description ?? suggestion.text, suggestion.partOfSpeech)}`}
              >
                <Text style={styles.suggestionText} numberOfLines={2}>
                  {suggestion.partOfSpeech ? (
                    <Text style={styles.suggestionPartOfSpeech}>{suggestion.partOfSpeech.toLowerCase()} </Text>
                  ) : null}
                  {shownDefinition(suggestion.description ?? suggestion.text, suggestion.partOfSpeech)}
                </Text>
              </TouchableOpacity>
            ))}
        </View>
      )}

      {hasActions ? (
        <View style={styles.actionRow}>
          {onExplain && word && context.trim() ? (
            <TouchableOpacity style={styles.undoButton} onPress={() => onExplain(context.trim())} accessibilityRole="button" accessibilityLabel="Explain in Google">
              <Ionicons name="logo-google" size={16} color={Colors.primaryLight} />
              <Text style={styles.undoButtonText}>Explain in Google</Text>
            </TouchableOpacity>
          ) : null}
          {onPickSentence && context.trim() ? (
            <TouchableOpacity style={styles.undoButton} onPress={onPickSentence} accessibilityRole="button" accessibilityLabel="Pick sentence">
              <Ionicons name="swap-horizontal-outline" size={16} color={Colors.primaryLight} />
              <Text style={styles.undoButtonText}>Pick sentence</Text>
            </TouchableOpacity>
          ) : null}
          {onTranslate && !translation && context.trim() ? (
            <TouchableOpacity style={styles.undoButton} disabled={translating} onPress={() => onTranslate(context.trim())} accessibilityRole="button" accessibilityLabel="Translate in DeepL">
              <Ionicons name="language-outline" size={16} color={Colors.primaryLight} />
              <Text style={styles.undoButtonText}>{translating ? 'Translating in DeepL' : 'Translate in DeepL'}</Text>
            </TouchableOpacity>
          ) : null}
          {translation && onDeleteTranslation ? (
            <TouchableOpacity style={styles.undoButton} onPress={onDeleteTranslation} accessibilityRole="button" accessibilityLabel="Delete translation">
              <Ionicons name="trash-outline" size={16} color={Colors.primaryLight} />
              <Text style={styles.undoButtonText}>Delete translation</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {isRemoved && onUndoRemove && (
        <TouchableOpacity style={styles.undoButton} onPress={onUndoRemove}>
          <Ionicons name="arrow-undo-outline" size={18} color={Colors.primary} />
          <Text style={styles.undoButtonText}>Undo remove</Text>
        </TouchableOpacity>
      )}
      </View>
      {arrow}
    </View>
  );
}

const ROW_HEIGHT = 44;
const ARROW_SIZE = 32;

const styles = StyleSheet.create({
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.badge,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  typeChipUnset: {
    borderStyle: 'dashed',
    borderColor: Colors.primary,
  },
  typeChipText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  typeChipTextUnset: {
    color: Colors.primary,
  },
  // Each context is its own card, headed by its song
  container: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  containerNew: {
    borderColor: Colors.success,
  },
  containerOpen: {
    borderColor: Colors.primary,
  },
  containerRemoved: {
    backgroundColor: 'rgba(255, 107, 107, 0.08)',
    borderColor: Colors.danger,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.surfaceLight,
  },
  headerSong: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerTitle: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  chapterText: {
    marginTop: 6,
    fontSize: 12,
    color: Colors.textMuted,
  },
  headerArtist: {
    flexShrink: 1,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  newTag: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    backgroundColor: 'rgba(0, 184, 148, 0.15)',
  },
  newTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.success,
  },
  deletedTag: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    backgroundColor: 'rgba(255, 107, 107, 0.15)',
  },
  deletedTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.danger,
  },
  body: {
    padding: 12,
    gap: 8,
  },
  arrow: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: ARROW_SIZE,
    height: ARROW_SIZE,
    borderRadius: ARROW_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceLight,
  },
  // With no buttons in its last row, the open card keeps a row for the arrow
  bodyOverArrow: {
    paddingBottom: ARROW_SIZE + 12,
  },
  foldedContext: {
    fontSize: 15,
    color: Colors.text,
    fontStyle: 'italic',
  },
  foldedSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    minHeight: 30,
    paddingRight: ARROW_SIZE + 4,
  },
  foldedNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingRight: ARROW_SIZE + 4,
  },
  foldedNoteText: {
    flex: 1,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  lineNote: {},
  foldedEmoji: {
    fontSize: 18,
  },
  foldedDefinition: {
    flex: 1,
    fontSize: 15,
    color: Colors.text,
  },
  foldedDefinitionEmpty: {
    color: Colors.textMuted,
    fontStyle: 'italic',
  },
  foldedType: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  suggestionsLabel: { ...ui.sectionLabel, marginTop: 2, marginBottom: -2 },
  field: {
  },
  contextDisplay: {
  },
  translationText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  translationSelectable: {
    marginHorizontal: -2,
  },
  fieldInput: {
    backgroundColor: Colors.background,
    borderRadius: 10,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.text,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  // The emoji button and the definition share one box
  contextRow: {
    flexDirection: 'row',
    height: ROW_HEIGHT,
    backgroundColor: Colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  rowInput: {
    flex: 1,
    paddingVertical: 0,
    paddingHorizontal: 12,
    fontSize: 15,
    color: Colors.text,
  },
  ipaInput: {
    width: 130,
    paddingVertical: 2,
    fontSize: 12,
    color: Colors.text,
  },
  ipaChipUnset: {
    borderStyle: 'dashed',
  },
  ipaChipPicked: {
    borderColor: Colors.primary,
  },
  // The word's first IPA, shown while the line has none of its own
  ipaChipTextDefault: {
    color: Colors.textMuted,
  },
  contextDefinitionField: {
    flex: 1,
    justifyContent: 'center',
  },
  fieldInputWithButton: {
    paddingRight: 40,
  },
  lowercaseButton: {
    position: 'absolute',
    right: 6,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  lowercaseButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primaryLight,
  },
  emojiButton: {
    width: ROW_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  emojiButtonText: {
    fontSize: 22,
    textAlign: 'center',
  },
  emojiSuggested: {
    opacity: 0.4,
  },
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionButton: {
    backgroundColor: Colors.background,
    borderRadius: Radius.button,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    maxWidth: '100%',
  },
  suggestionText: {
    color: Colors.text,
    fontSize: 14,
  },
  suggestionPartOfSpeech: {
    color: Colors.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 16,
    // Clear of the arrow, and still centered
    paddingHorizontal: ARROW_SIZE,
  },
  undoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  besideNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  besideNoteText: {
    flexShrink: 1,
    fontSize: 12,
    color: Colors.textMuted,
  },
  besideMissing: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(253,203,110,0.08)',
  },
  besideMissingText: {
    flex: 1,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  undoButtonText: {
    color: Colors.primaryLight,
    fontSize: 14,
    fontWeight: '500',
  },
});