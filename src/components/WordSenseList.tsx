import { bookLabels, useBooks, type BookLabel } from '../store/useBooks';
import { useSnippets } from '../store/useSnippets';
import { snippetIdOf, snippetPlace, snippetSource } from '../utils/snippets/snippets';
import { isHiddenBare, isHiddenBlank } from '../utils/hiddenBlankSense';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import WordSenseCard from './WordSenseCard';
import DeepLWorker from './DeepLWorker';
import { learnFromFor, useLearnFrom } from '../utils/learnFrom';
import BesideSentencePicker from './BesideSentencePicker';
import { isLookupSentence, useBesideSentences } from '../store/useBesideSentences';
import { pickKey } from '../utils/books/besideSentence';
import { getSentenceTranslation, useSentenceTranslations } from '../store/useSentenceTranslations';
import { useStore } from '../store/useStore';
import { Colors } from '../constants/theme';
import type { WiktionaryDefinition } from '../utils/wiktionary';
import type { PartOfSpeech } from '../utils/partOfSpeech';
import type { BookPlace, HighlightPart } from '../types';
import { meaningKey } from '../utils/wordMeanings';
import { openContextUid } from '../utils/openContext';

export interface WordSenseData {
  uid: number;
  context: string;
  emoji: string;
  ipa: string;
  definition: string;
  songId?: string;
  songName?: string;
  /** A context from a book (LYR-187) */
  bookId?: string;
  bookTitle?: string;
  bookAt?: BookPlace;
  translation?: string;
  translationIcons?: (string | null)[];
  fromSong?: boolean;
  occurrence?: number;
  // Where the definition was picked in the translation
  definitionAt?: number;
  highlight?: HighlightPart[];
  // The saved or chosen word type; left out, it's found from the definition when saving
  partOfSpeech?: PartOfSpeech;
  /** Not shown above the lyrics, still used by quizzes */
  hideAbove?: boolean;
  isNew?: boolean;
  /** The empty context a word opened without a line starts with; hidden until it's used (LYR-145) */
  blank?: boolean;
  /** The base or form this context is saved on, when it isn't the word shown; saving keeps it there */
  ownerId?: string;
}

interface WordSenseListProps {
  /** The word's language, for its lines' colors and IPA */
  language?: string;
  /** A word of a context's line was tapped, to look it up: its song, line and translation come along */
  onWordPress?: (word: string, occurrence: number, block: WordSenseData) => void;
  /** Opens the Google tab asking what the word means in a context's line */
  onExplain?: (line: string) => void;
  wordSenses: WordSenseData[];
  undoData: {
    block: WordSenseData;
    index: number;
  } | null;
  displayWord?: string;
  songName?: string;
  artistName?: string;
  ipaPlaceholder: string;
  /** The word's IPAs, for a context to pick the one its line is sung with */
  wordIpas?: string[];
  isNewWord: boolean;
  definitionSuggestions?: WiktionaryDefinition[];
  onUpdateWordSense: (index: number, field: keyof WordSenseData, value: string | number | boolean, at?: number, partOfSpeech?: WordSenseData['partOfSpeech'], highlight?: WordSenseData['highlight'] | null) => void;
  onEmojiPress: (index: number) => void;
  onRemoveWordSense: (index: number) => void;
  onUndoRemove: () => void;
  /** False when opened from the Words screen: no context is open until one is tapped */
  openByDefault?: boolean;
  /** A meaning picked in the Meanings section: its contexts are outlined, the others dimmed */
  highlightedMeaning?: string;
  /** The card a lookup opened onto, open unless another one is tapped (LYR-259) */
  anchorUid?: number;
  /** Each card's view, to keep it where it was on screen across a lookup */
  cardRef?: (uid: number, view: View | null) => void;
  /** A card moved or changed size */
  onCardLayout?: () => void;
  /** A card was folded with its arrow (LYR-426) */
  onFold?: (uid: number) => void;
  /** A sentence of the version beside a book was picked as a context's translation (LYR-237), to keep on the saved word */
  onTranslationPicked?: (block: WordSenseData, text: string) => void;
}

type SenseListItem =
  | {
      type: 'sense';
      block: WordSenseData;
      senseIndex: number;
    }
  | {
      type: 'removed';
      block: WordSenseData;
    };

/** The title of the chapter a book context is from */
function chapterOf(book: BookLabel | undefined, block: WordSenseData): string | undefined {
  const at = block.bookAt?.chapter;
  return at === undefined ? undefined : book?.chapters[at]?.title;
}

export default function WordSenseList({
  language,
  onWordPress,
  onExplain,
  wordSenses,
  undoData,
  displayWord,
  songName,
  artistName,
  ipaPlaceholder,
  wordIpas,
  isNewWord,
  definitionSuggestions,
  onUpdateWordSense,
  onEmojiPress,
  onRemoveWordSense,
  onUndoRemove,
  openByDefault = true,
  highlightedMeaning,
  anchorUid,
  cardRef,
  onCardLayout,
  onFold,
  onTranslationPicked,
}: WordSenseListProps) {
  const songs = useStore((s) => s.songs);
  const songsById = useMemo(() => new Map(songs.map((song) => [song.id, song])), [songs]);
  const books = useBooks((s) => bookLabels(s.books));
  const booksLoaded = useBooks((s) => s.loaded);
  const snippets = useSnippets((s) => s.snippets);
  const snippetsLoaded = useSnippets((s) => s.loaded);
  const songOf = (block: WordSenseData) => {
    // A context from a snippet (LYR-488) names who wrote it, and its song as it is now
    const snippetId = snippetIdOf(block.bookId);
    if (snippetId) {
      const snippet = snippets.find((s) => s.id === snippetId);
      const songName = snippet?.songId ? songsById.get(snippet.songId)?.songName ?? snippet.songName : undefined;
      return {
        song: undefined,
        songTitle: snippet ? snippetSource(snippet) : block.bookTitle,
        songArtist: songName ? `♫ ${songName}` : undefined,
        fromBook: true,
        fromSnippet: true,
        chapterTitle: undefined,
        bookDeleted: snippetsLoaded && !snippet,
        bookLink: snippet ? { bookId: block.bookId!, at: snippetPlace(snippet, block) } : undefined,
      };
    }
    // A context from a book shows the book and its author where a song's name and artist would be
    if (block.bookId && !block.songId) {
      const book = books.find((b) => b.id === block.bookId);
      return {
        song: undefined,
        songTitle: book?.title ?? block.bookTitle,
        songArtist: book?.author,
        fromBook: true,
        chapterTitle: chapterOf(book, block),
        // Deleted from Books (and not just not loaded yet); else its header opens the sentence there
        bookDeleted: booksLoaded && !book,
        bookLink: book && block.bookAt ? { bookId: book.id, at: block.bookAt } : undefined,
      };
    }
    const song = block.songId ? songsById.get(block.songId) : undefined;
    return {
      song,
      songTitle: song?.songName ?? block.songName ?? (block.songId ? songName : undefined),
      songArtist: song ? song.artistName : block.songId ? artistName : undefined,
    };
  };

  // A context's line being translated by its DeepL button: a hidden DeepL page, kept on the context once it answers
  const [learnFrom] = useLearnFrom();
  const [translating, setTranslating] = useState<{ uid: number; text: string } | null>(null);
  const sentenceTranslations = useSentenceTranslations((s) => s.sentences);
  const setSentenceTranslation = useSentenceTranslations((s) => s.set);
  const loadSentenceTranslations = useSentenceTranslations((s) => s.load);
  useEffect(() => void loadSentenceTranslations(), [loadSentenceTranslations]);
  const [flushKey, setFlushKey] = useState(0);
  useEffect(() => {
    if (!translating) return;
    setFlushKey((k) => k + 1);
    // Gives up after a while, so the button can be pressed again
    const timer = setTimeout(() => setTranslating(null), 30000);
    return () => clearTimeout(timer);
  }, [translating?.uid]);
  const saveDeepLTranslation = (translation: string) => {
    if (!translating) return;
    setSentenceTranslation(translating.text, translation);
    setTranslating(null);
  };

  // One context is open at a time, so its Wiktionary suggestions show once; the others fold
  // A book read with a version beside it (LYR-237): the tapped sentence's match there, and the sentence picker
  const besideLookup = useBesideSentences((s) => s.lookup);
  const besidePicks = useBesideSentences((s) => s.picks);
  const setBesidePick = useBesideSentences((s) => s.setPick);
  const loadBesidePicks = useBesideSentences((s) => s.load);
  useEffect(() => void loadBesidePicks(), [loadBesidePicks]);
  const [pickingUid, setPickingUid] = useState<number | null>(null);
  const besideOf = (block: WordSenseData) => (isLookupSentence(besideLookup, block.bookId, block.bookAt, block.context) ? besideLookup : null);
  const pickingIndex = pickingUid === null ? -1 : wordSenses.findIndex((b) => b.uid === pickingUid);
  const pickingBlock = pickingIndex >= 0 ? wordSenses[pickingIndex] : undefined;
  const pickingLookup = pickingBlock ? besideOf(pickingBlock) : null;
  const takeBesideSentence = (text: string) => {
    if (!pickingBlock || !pickingLookup) return;
    setBesidePick(pickKey(pickingLookup.bookId, pickingLookup.versionId, pickingLookup.at), text);
    onUpdateWordSense(pickingIndex, 'translation', text);
    onTranslationPicked?.(pickingBlock, text);
    setPickingUid(null);
  };

  const [openUid, setOpenUid] = useState<number | undefined>();
  const [foldedUid, setFoldedUid] = useState<number | undefined>();
  const openCard = (uid: number) => {
    setOpenUid(uid);
    setFoldedUid(undefined);
  };
  const foldCard = (uid: number) => {
    setFoldedUid(uid);
    onFold?.(uid);
  };
  const isHidden = (block: WordSenseData) => isHiddenBlank(block) || isHiddenBare(block, wordSenses);
  const shownSenses = wordSenses.filter((b) => !isHidden(b));
  const shownOpenUid = openContextUid(wordSenses, shownSenses, { openUid, foldedUid, anchorUid, openByDefault });
  // Open a context as soon as it's added
  const previousCount = useRef(wordSenses.length);
  useEffect(() => {
    const last = wordSenses[wordSenses.length - 1];
    if (wordSenses.length > previousCount.current && last?.isNew) setOpenUid(last.uid);
    previousCount.current = wordSenses.length;
  }, [wordSenses]);

  const items: SenseListItem[] = [];
  let senseIndex = 0;
  const totalSlots = wordSenses.length + (undoData ? 1 : 0);
  const removedPosition = undoData ? undoData.index : -1;

  for (let position = 0; position < totalSlots; position++) {
    if (position === removedPosition && undoData) {
      items.push({
        type: 'removed',
        block: undoData.block,
      });
    } else {
      items.push({
        type: 'sense',
        block: wordSenses[senseIndex],
        senseIndex,
      });
      senseIndex++;
    }
  }

  return (
    <>
      {translating ? (
        <DeepLWorker from={language ?? 'English'} to={learnFromFor(language, learnFrom)} text={translating.text} flushKey={flushKey} onTranslation={(_source, text) => saveDeepLTranslation(text)} />
      ) : null}
      {pickingLookup && pickingBlock ? (
        <BesideSentencePicker
          lookup={pickingLookup}
          current={pickingBlock.translation}
          word={displayWord}
          onUse={takeBesideSentence}
          onDeepL={() => {
            setPickingUid(null);
            setTranslating({ uid: pickingBlock.uid, text: pickingBlock.context.trim() });
          }}
          onClose={() => setPickingUid(null)}
        />
      ) : null}
      {items.map((item) => {

        if (item.type === 'removed') {
          return (
            <View
              key="removed"
              style={styles.wordSenseWrapper}
            >
              <WordSenseCard
                context={item.block.context}
                onContextChange={() => {}}
                emoji={item.block.emoji}
                onEmojiPress={() => {}}
                ipa={item.block.ipa}
                onIpaChange={() => {}}
                ipaPlaceholder={ipaPlaceholder}
                definition={item.block.definition}
                onDefinitionChange={() => {}}
                onUndoRemove={onUndoRemove}
                word={displayWord}
                occurrence={item.block.occurrence}
                translation={item.block.translation}
                translationIcons={item.block.translationIcons}
                fromSong={item.block.fromSong}
                songName={songName}
                artistName={artistName}
                {...songOf(item.block)}
                language={language}
                isRemoved
              />
            </View>
          );
        }

        const { block, senseIndex: currentSenseIndex } = item;
        if (isHidden(block)) return null;
        // A DeepL translation of the sentence, shared by every word saved from it, when the line has no translation of its own
        const deeplTranslation = block.translation ? undefined : getSentenceTranslation(sentenceTranslations, block.context);
        const highlighted = !!highlightedMeaning && meaningKey(block.definition) === highlightedMeaning;
        const beside = besideOf(block);
        const shownTranslation = block.translation || deeplTranslation;
        const pickedHere = !!beside && !!block.translation && besidePicks[pickKey(beside.bookId, beside.versionId, beside.at)] === block.translation.trim();
        const besideTitle = beside ? `${beside.versionFlag ? `${beside.versionFlag} ` : ''}${beside.versionTitle}` : '';
        return (
          <View
            key={block.uid}
            ref={cardRef ? (view) => cardRef(block.uid, view) : undefined}
            onLayout={onCardLayout}
            collapsable={false}
            style={[
              styles.wordSenseWrapper,
              highlighted && styles.highlighted,
              highlightedMeaning && !highlighted && styles.dimmed,
            ]}
          >
            <WordSenseCard
              context={block.context}
              onContextChange={(value) => onUpdateWordSense(currentSenseIndex, 'context', value)}
              emoji={block.emoji}
              onEmojiPress={() => onEmojiPress(currentSenseIndex)}
              onEmojiChange={(value) => onUpdateWordSense(currentSenseIndex, 'emoji', value)}
              ipa={block.ipa}
              onIpaChange={(value) => onUpdateWordSense(currentSenseIndex, 'ipa', value)}
              ipaPlaceholder={ipaPlaceholder}
              wordIpas={wordIpas}
              definition={block.definition}
              onDefinitionChange={(value, at, partOfSpeech, highlight) => onUpdateWordSense(currentSenseIndex, 'definition', value, at, partOfSpeech, highlight)}
              definitionAt={block.definitionAt}
              highlight={block.highlight}
              definitionSuggestions={definitionSuggestions}
              partOfSpeech={block.partOfSpeech}
              onPartOfSpeechChange={(value) => onUpdateWordSense(currentSenseIndex, 'partOfSpeech', value)}
              hideAbove={block.hideAbove}
              onHideAboveChange={(value) => onUpdateWordSense(currentSenseIndex, 'hideAbove', value)}
              onRemove={() => onRemoveWordSense(currentSenseIndex)}
              word={displayWord}
              occurrence={block.occurrence}
              onOccurrenceChange={
                isNewWord || !block.fromSong
                  ? (value) => onUpdateWordSense(currentSenseIndex, 'occurrence', value)
                  : undefined
              }
              translation={block.translation || deeplTranslation}
              translationIcons={block.translationIcons}
              fromSong={block.fromSong}
              songName={songName}
              artistName={artistName}
              isNew={!!block.isNew}
              {...songOf(block)}
              language={language}
              onExplain={onExplain}
              onTranslate={() => setTranslating({ uid: block.uid, text: block.context.trim() })}
              translating={translating?.uid === block.uid}
              onDeleteTranslation={deeplTranslation ? () => setSentenceTranslation(block.context, '') : undefined}
              besideNote={beside && block.translation ? `From ${beside.versionTitle}, ${pickedHere ? 'picked by you' : 'matched'}` : undefined}
              besideMissing={beside && !shownTranslation ? `No sure match in ${besideTitle} for this sentence.` : undefined}
              onPickSentence={beside ? () => setPickingUid(block.uid) : undefined}
              onWordPress={onWordPress ? (tapped, tappedOccurrence) => onWordPress(tapped, tappedOccurrence, block) : undefined}
              expanded={block.uid === shownOpenUid}
              onExpand={() => openCard(block.uid)}
              onCollapse={() => foldCard(block.uid)}
            />
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  wordSenseWrapper: {
    marginBottom: 4,
  },
  // Outside the card's own border, without moving it
  highlighted: {
    margin: -2,
    marginBottom: 2,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.primaryLight,
  },
  dimmed: {
    opacity: 0.4,
  },
});
