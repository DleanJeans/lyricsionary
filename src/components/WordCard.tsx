import { Ionicons } from '@expo/vector-icons';
import { daysBetween } from '../utils/days';
import { openWordDetails } from '../navigation/embeddedLookup';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TouchableOpacity, View, Text as RNText } from 'react-native';
import { Swipeable, type GestureType } from 'react-native-gesture-handler';
import { ListenFromHere } from './ListenBar';
import { Morph } from './GuessFlight';
import LanguagePill from './LanguagePill';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, getMasteryLevelColor, ui, Radius } from '../constants/theme';
import { useWiktionaryPronunciation } from '../hooks/useWiktionaryPronunciation';
import { useBooks } from '../store/useBooks';
import { useBookSettings } from '../store/useBookSettings';
import { useSnippets } from '../store/useSnippets';
import { isSnippetBookId, snippetIdOf, snippetSavedTitle } from '../utils/snippets/snippets';
import { useStore } from '../store/useStore';
import { WordEntry } from '../types';
import { prepareEmojiSuggestions } from '../utils/emojiSuggestion';
import { displayIpa, splitIpas } from '../utils/ipaList';
import { brAndPt, isPortugueseLanguage } from '../languages/portuguese';
import { findSearchMatches } from '../utils/search';
import { nextDueAt } from '../utils/wordQuiz';
import { emojisByCategory } from 'rn-emoji-keyboard';
import { USE_NATIVE_DRIVER } from '../utils/nativeDriver';
import { isGermanLanguage } from '../languages/german';
import AlsoInSongs from './AlsoInSongs';
import WordTransformButtons from './WordTransformButtons';
import CompoundSplitEditor, { SplitButton, useCompoundSplit } from './CompoundSplitEditor';
import QuickNote from './QuickNote';
import DueLabel from './DueLabel';
import MasteryLevelBadge from './MasteryLevelBadge';
import { WordSkillBars } from './WordSkills';
import { SkillPercents } from './SkillPercents';
import SavedPill from './SavedPill';
import HighlightedText from './HighlightedText';
import RollingText from './RollingText';
import HoldToDeleteButton from './HoldToDeleteButton';
import PronunciationAudio from './PronunciationAudio';
import { useCanSpeak } from '../hooks/useCanSpeak';
import { Text } from './Text';
import LowercaseIcon from './LowercaseIcon';
import { hasSenses, meaningScores, scoreLevel, wordScore } from '../utils/skills';
import { hasCapitals } from '../utils/wordForms';
import { wordsLineContext } from '../utils/textSource';
import { BOOK_LINE_LIMIT, charsForWidth, clipAroundWord } from '../utils/clipAroundWord';
import { useWordsSource } from '../hooks/useWordsSource';
import { usesSwipeDelete, wordsTableColumns, SKILLS_WIDTH, type TableSkills } from '../utils/wordsTable';
import type { BookRef } from '../types';
import RowUndoButton from './RowUndoButton';
import { perfMark } from '../utils/perfLog';
import { WordLevelPill } from '../features/cefrlex';

interface WordCardProps {
  item: WordEntry;
  isWide?: boolean;
  searchQuery?: string;
  showDelete?: boolean;
  showClose?: boolean;
  onClose?: () => void;
  onDelete?: (item: WordEntry, close: () => void) => void;
  source?: 'Learn' | 'Words';
  songId?: string;
  songName?: string;
  artistName?: string;
  /** Books mode: the book's place the word was tapped at, in place of a song */
  book?: BookRef;
  lyricsLine?: string;
  translationLine?: string;
  originalLanguages?: string[];
  occurrence?: number;
  /** Shown under the word in Learn, e.g. a quiz on its meaning */
  quiz?: React.ReactNode;
  /** Learn: unsaves the word, from the trash icon beside Ignore and Close */
  onRemove?: (item: WordEntry) => void;
  /** Learn: unsaves the word and ignores it, as the new word card's Ignore button does */
  onIgnore?: (item: WordEntry) => void;
  /** Learn: lowercases the saved word and its meanings, as Look Up's Lowercase button does */
  onLowercase?: (item: WordEntry) => void;
  /** Learn sheet: the "1 of 3" stepper, shown on the card's top row beside its buttons */
  stepper?: React.ReactNode;
  /** Learn: the word was just saved from a tap, so its card shows Saved for a moment */
  justSaved?: boolean;
  /** Learn: the word's quiz is waiting for an answer, so Also in hides its lines' translations */
  quizPending?: boolean;
  /** Learn: the quiz shows its result, with the next quiz time on its row instead of above it */
  quizAnswered?: boolean;
  /** Learn on a phone: the card sits in a sheet under the lyrics, so it drops its own box, keeps the
   * audio beside the word and folds Also in to one line */
  inSheet?: boolean;
  /** Words: show the lyric line the word was saved from, with its song */
  showLyricLine?: boolean;
  /** Words: one language is picked, so its flag on every word would say nothing (LYR-492) */
  hideFlag?: boolean;
  /** Words on wide web: the word as one table row across the full width */
  tableRow?: boolean;
  /** Table rows: whether a language in the list has levels, so it keeps the CEFR column */
  levelColumn?: boolean;
  /** Words on wide web: each skill's % in the table row (LYR-437) */
  tableSkills?: TableSkills | null;
  /** Words on wide web: a card, where the table doesn't fit, shows each skill's % beside its meaning */
  cardSkills?: boolean;
  /** Web table row of a word just deleted (LYR-188): dimmed, with Undo in place of its trash button */
  rowUndo?: RowUndo;
  /** Starts with the skill bars open, as they were on the new word card (TappedWordCard) */
  levelOpen?: boolean;
  /** The reader: the voice starts at the word's sentence (LYR-419) */
  onListen?: () => void;
}

export interface RowUndo {
  durationMs: number;
  /** The wait ended: the row folds away over foldMs, then the word is deleted */
  folding: boolean;
  foldMs: number;
  /** The pointer is on the row, so the wait stops */
  paused: boolean;
  onUndo: (id: string) => void;
  onHover: (id: string, hovered: boolean) => void;
}

function WordCard({
  item,
  isWide = false,
  searchQuery = '',
  showDelete = true,
  showClose = false,
  onClose,
  onDelete,
  source,
  songId,
  songName,
  artistName,
  book,
  lyricsLine,
  translationLine,
  originalLanguages,
  occurrence,
  quiz,
  onRemove,
  onIgnore,
  onLowercase,
  stepper,
  justSaved = false,
  quizPending = false,
  quizAnswered = false,
  inSheet = false,
  showLyricLine = true,
  tableRow = false,
  levelColumn = true,
  hideFlag = false,
  tableSkills = null,
  cardSkills = false,
  rowUndo,
  levelOpen = false,
  onListen,
}: WordCardProps) {
  const navigation = useNavigation<any>();
  const setWordSkill = useStore((s) => s.setWordSkill);
  const setAllWordSkills = useStore((s) => s.setAllWordSkills);
  // A book's word follows the Book settings' Auto-play audio (LYR-214), a song's Learn's
  const learnAutoPlay = useStore((s) => s.autoPlayAudio);
  const bookAutoPlay = useBookSettings((s) => s.autoPlayAudio);
  const autoPlayAudio = (book ? bookAutoPlay : learnAutoPlay) && showClose;
  // Learn: the level badge opens a level picker, to change it without opening the word
  const [choosingLevel, setChoosingLevel] = useState(levelOpen);
  // Closed again on another word; `levelOpen` only says how this one starts
  useEffect(() => setChoosingLevel(levelOpen), [item.id]);
  const swipeableRef = useRef<Swipeable>(null);
  // A sideways drag on a long word scrolls the word: the card's swipe to delete waits for it (LYR-178)
  const wordDragRef = useRef<GestureType | undefined>(undefined);
  // Learn: a German word can be split into its parts by hand
  const split = useCompoundSplit(item.word, showClose && isGermanLanguage([item.language]));
  // Only the Learn screen's card for the selected word, not every card in the Words list
  const wiktionary = useWiktionaryPronunciation(item.word, item.language, {
    enabled: showClose,
    savedAudio: item.audio,
    needsIpa: !item.pronunciation || (isPortugueseLanguage(item.language) && !brAndPt(item).pt),
  });
  // No recording: the device's voice says the word instead, on the selected card once Wiktionary has answered
  const voiceText = showClose && !wiktionary.pending && wiktionary.audio.length === 0 ? item.word : undefined;
  const voiceOk = useCanSpeak(voiceText ? item.language : undefined);
  const hasAudio = wiktionary.audio.length > 0 || (!!voiceText && voiceOk);
  // Look up opens without first reading every emoji's name for its suggestions
  useEffect(() => {
    if (!showClose) return;
    const timer = setTimeout(() => prepareEmojiSuggestions(emojisByCategory), 500);
    return () => clearTimeout(timer);
  }, [showClose]);
  // Words saved before recordings were kept get them the first time they're selected
  const setWordAudio = useStore((s) => s.setWordAudio);
  useEffect(() => {
    if (showClose && !item.audio && wiktionary.loaded) setWordAudio(item.id, wiktionary.audio);
  }, [showClose, item.id, item.audio, wiktionary.loaded, wiktionary.audio, setWordAudio]);
  // Wiktionary's IPA until the word has one of its own. A Portuguese word has a Brazilian and a European one,
  // the preferred one first, each tagged
  const portugueseVariant = useStore((s) => s.portugueseVariant);
  const bracket = (one: string) => (/[/[\]]/.test(one) ? one : `/${one}/`);
  const tagged: { ipa: string; tag?: string }[] = (() => {
    if (!isPortugueseLanguage(item.language)) {
      return (item.pronunciation ? splitIpas(item.pronunciation) : wiktionary.ipa).map((ipa) => ({ ipa: bracket(ipa) }));
    }
    const own = brAndPt(item);
    const regional = wiktionary.regional;
    const br = own.br ? splitIpas(own.br) : regional ? regional.br : wiktionary.ipa;
    const pt = own.pt ? splitIpas(own.pt) : regional?.pt ?? [];
    const group = (ipas: string[], tag: string) => ipas.map((ipa) => ({ ipa: bracket(ipa), tag }));
    const [brGroup, ptGroup] = [group(br, 'BR'), group(pt, 'PT')];
    // A word with IPA for just one of them needs no tag
    if (brGroup.length === 0 || ptGroup.length === 0) return [...brGroup, ...ptGroup].map(({ ipa }) => ({ ipa }));
    return portugueseVariant === 'pt' ? [...ptGroup, ...brGroup] : [...brGroup, ...ptGroup];
  })();
  const allIpas = tagged.map((t) => t.ipa);
  // One IPA sits beside the word; several each get a box of their own below it
  const ipa = allIpas.length === 1 ? allIpas[0] : '';
  const [wordsSource] = useWordsSource();
  // The emoji of the selected line's context in Learn, otherwise the first context's
  const context =
    item.contexts?.find((c) => c.songId === songId && c.context === lyricsLine && (c.occurrence || 1) === (occurrence || 1)) ??
    item.contexts?.find((c) => c.songId === songId && c.context === lyricsLine) ??
    // Words: the line on its card, from the source picked there
    (showClose ? undefined : wordsLineContext(item.contexts, wordsSource)) ??
    item.contexts?.[0];
  const contextArtist = useStore((s) => (showClose || !context?.songId ? undefined : s.songs.find((song) => song.id === context.songId)?.artistName));
  // A book's line names its book, by its current title, where a song's line names the song (LYR-466)
  const lineBook = useBooks((s) => (showClose || !context?.bookId ? undefined : s.books.find((b) => b.id === context.bookId)));
  // A snippet's line (LYR-488) names who wrote it
  const snippetId = snippetIdOf(context?.bookId);
  const snippet = useSnippets((s) => (showClose || !snippetId ? undefined : s.snippets.find((x) => x.id === snippetId)));
  const sourceName = snippet ? snippetSavedTitle(snippet) : context?.bookId ? lineBook?.title ?? context.bookTitle : context?.songName;
  const flag = context?.emoji || item.emoji || getFlagForLanguage(item.language);

  const handleCardPress = () => {
    perfMark('word details tap');
    openWordDetails({
      word: item.word,
      wordId: item.id,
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

  const renderDeleteActions = () => {
    if (!showDelete) return null;
    return (
      <HoldToDeleteButton
        accessibilityLabel={`Unsave ${item.word}`}
        onDelete={() => onDelete?.(item, () => swipeableRef.current?.close())}
      />
    );
  };

  // The sheet's stepper takes the top row with the buttons; without one they sit beside the word like on a new word's card
  const inBar = inSheet && !!stepper;
  const badgeEl = (
    <MasteryLevelBadge level={item.masteryLevel} score={wordScore(item)} open={choosingLevel} onPress={() => setChoosingLevel((v) => !v)} />
  );
  const toolsEl = (
    <View style={[styles.headerTools, inBar && styles.headerToolsInBar]}>
                {showClose && isGermanLanguage([item.language]) && !split.editing && (
                  <SplitButton style={styles.toolButton} onPress={split.start} />
                )}
                {onLowercase && hasCapitals(item) && (
                  <TouchableOpacity
                    onPress={() => onLowercase(item)}
                    style={styles.toolButton}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel="Lowercase word and meanings"
                  >
                    <LowercaseIcon size={20} color={Colors.textSecondary} />
                  </TouchableOpacity>
                )}
                {onRemove && (
                  <TouchableOpacity
                    onPress={() => onRemove(item)}
                    style={styles.toolButton}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Unsave ${item.word}`}
                  >
                    <Ionicons name="trash-outline" size={20} color={Colors.danger} />
                  </TouchableOpacity>
                )}
                {onIgnore && (
                  <TouchableOpacity
                    onPress={() => onIgnore(item)}
                    style={styles.toolButton}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel="Ignore Word"
                  >
                    <Ionicons name="eye-off-outline" size={20} color={Colors.textSecondary} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.toolButton}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={`Close ${item.word}`}
                >
                  <Ionicons name="close" size={22} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>
  );

  const swipeDelete = usesSwipeDelete(tableRow, Platform.OS);
  const card = (
      <TouchableOpacity
        style={[styles.card, !showClose && styles.cardWords, isWide && styles.cardWide, inSheet && styles.cardInSheet, tableRow && styles.cardRow]}
        // Learn's card opens Look Up only from its Look up button, so a stray tap doesn't leave the song
        onPress={showClose ? undefined : handleCardPress}
        activeOpacity={1}
        accessibilityRole={showClose ? undefined : 'button'}
        accessibilityLabel={showClose ? undefined : `Open ${item.word}`}
      >
        {showClose ? (
          // Learn screen: same layout as the new word card
          <>
            {inBar && (
              // In the sheet the buttons don't fit beside the word, so they share the stepper's row, with the score at its left
              <View style={styles.sheetBar}>
                {badgeEl}
                <View style={styles.sheetBarEnd}>
                  {stepper}
                  {toolsEl}
                </View>
              </View>
            )}
            <View style={styles.header}>
              {/* Level, word and IPA share a row; a long word wraps and its IPA follows it */}
              <View style={styles.title}>
                {!inBar && badgeEl}
                {/* The IPA sits inside the word's text so they share a baseline */}
                <Text style={styles.titleWordText}>
                  {item.word}
                  {ipa ? <RNText style={styles.ipaInline}>{`  ${ipa}`}</RNText> : null}
                </Text>
                <WordLevelPill word={item.word} language={item.language} forms={item.forms} detail />
                <LanguagePill language={item.language} languages={originalLanguages} />
                {inSheet && hasAudio && <PronunciationAudio audio={wiktionary.audio} wordId={item.id} tools={false} compact short autoPlay={autoPlayAudio} speechText={voiceText} speechLanguage={item.language} />}
                {justSaved && <SavedPill />}
              </View>
              {!inBar && toolsEl}
            </View>
            {allIpas.length > 1 && (
              <View style={styles.ipaBoxes}>
                {tagged.map(({ ipa: one, tag }) => {
                  // The one this line is sung with: the context's own, else the first
                  const bare = (s: string) => s.replace(/[/[\]]/g, '').trim();
                  const used = context?.ipa ? bare(context.ipa) === bare(one) : one === allIpas[0];
                  return (
                    <View key={`${tag}${one}`} style={[styles.ipaBox, used && styles.ipaBoxUsed]} accessibilityLabel={used ? `IPA ${one}, used in this line` : `IPA ${one}`}>
                      {tag ? <Text style={[styles.ipaBoxTag, used && styles.ipaBoxTextUsed]}>{tag}</Text> : null}
                      <Text style={[styles.ipaBoxText, used && styles.ipaBoxTextUsed]}>{one}</Text>
                    </View>
                  );
                })}
              </View>
            )}
            {!inSheet && hasAudio && (
              <View style={styles.ipaRow}>
                <PronunciationAudio audio={wiktionary.audio} wordId={item.id} tools={false} compact short autoPlay={autoPlayAudio} speechText={voiceText} speechLanguage={item.language} />
              </View>
            )}
            {/* A word with several meanings names them there, which would give a guess away (LYR-335) */}
            {choosingLevel && !(quizPending && hasSenses(item)) && (
              <View style={styles.levelPicker}>
                <WordSkillBars entry={item} bare={inSheet} onSetSkill={(skill, value, meaning) => void setWordSkill(item.id, skill, value, meaning)} onSetAll={(value) => void setAllWordSkills(item.id, value)} />
              </View>
            )}
            {split.parts && !split.editing && (
              <Text style={styles.compoundText}>{split.parts.map((p) => p.text).join(' · ')}</Text>
            )}
            {split.editing && <CompoundSplitEditor word={item.word} split={split} />}
            {!quizAnswered && <DueLabel entry={item} />}
            <QuickNote entry={item} />
            {quiz}
            {/* Not while the quiz waits for an answer, since Look Up would give it away */}
            {(!quizPending || !!onListen) && (
              <View style={styles.wordActions}>
                {onListen && <ListenFromHere onPress={onListen} style={styles.listen} />}
                {!quizPending && (
                  <Morph piece="button" color={Colors.primary} fromColor={Colors.primary} label="Check" style={styles.lookUp}>
                    <TouchableOpacity
                      style={[styles.lookUpButton, styles.lookUpClear]}
                      onPress={handleCardPress}
                      accessibilityRole="button"
                      accessibilityLabel={`Look up ${item.word}`}
                    >
                      <Ionicons name="search" size={16} color={Colors.white} />
                      <Text style={styles.lookUpText}>Look up</Text>
                    </TouchableOpacity>
                  </Morph>
                )}
              </View>
            )}
            {/* A split compound's parts to look up on their own, e.g. Falsch and parker */}
            {!quizPending && !split.editing && (split.parts || /[\s-]/.test(item.word.trim().replace(/^-+|-+$/g, ''))) && (
              <WordTransformButtons
                word={item.word}
                language={item.language}
                songId={songId}
                songName={songName}
                artistName={artistName}
                lyricsLine={lyricsLine}
                translationLine={translationLine}
                originalLanguages={originalLanguages}
                source="Learn"
                book={book}
                occurrence={occurrence}
                hideOriginalWord
                compact
                extraWords={split.parts?.map((p) => p.lookup)}
              />
            )}
            <AlsoInSongs item={item} songId={songId} hideTranslations={quizPending} folded={inSheet} />
          </>
        ) : tableRow ? (
          <WordsRowContent
            item={item}
            flag={hideFlag ? '' : flag}
            context={context}
            artistName={context?.bookId ? lineBook?.author : contextArtist}
            sourceName={sourceName}
            searchQuery={searchQuery}
            showLyricLine={showLyricLine}
            skills={tableSkills}
            levelColumn={levelColumn}
            onDelete={!swipeDelete && showDelete && onDelete ? () => onDelete(item, () => {}) : undefined}
            rowUndo={swipeDelete ? undefined : rowUndo}
          />
        ) : (
          <WordsCardContent
            item={item}
            flag={hideFlag ? '' : flag}
            context={context}
            artistName={context?.bookId ? lineBook?.author : contextArtist}
            sourceName={sourceName}
            searchQuery={searchQuery}
            showLyricLine={showLyricLine}
            wordDragRef={wordDragRef}
            showSkills={cardSkills}
          />
        )}
      </TouchableOpacity>
  );
  // Wide web rows have no swipe: the trash button at the row's end deletes instead, and turns into Undo for a few seconds (LYR-188)
  if (!swipeDelete) return <FoldingRow folding={!!rowUndo?.folding} ms={rowUndo?.foldMs ?? 0}>{card}</FoldingRow>;
  return (
    <Swipeable
      ref={swipeableRef}
      renderRightActions={renderDeleteActions}
      overshootRight={false}
      useNativeAnimations={USE_NATIVE_DRIVER}
      waitFor={wordDragRef}
    >
      {card}
    </Swipeable>
  );
}

/**
 * Drawn again only when its props change (its store values still update it): the Words list keeps every
 * card it has drawn, so a word marked 100% or saved would otherwise draw all of them again
 */
export default React.memo(WordCard);

/** "Due", "5h", "tomorrow" or "in 3 days" for a word's next quiz; "Known" once it has none */
function shortDue(item: WordEntry, now: number): { text: string; due: boolean } | null {
  const dueAt = nextDueAt(item, now);
  if (dueAt === null) return item.masteryLevel === 'Known' ? { text: '100%', due: false } : null;
  if (dueAt <= now) return { text: 'Due', due: true };
  const hours = Math.ceil((dueAt - now) / (60 * 60 * 1000));
  if (hours < 12) return { text: `in ${hours}h`, due: false };
  const days = daysBetween(now, dueAt);
  if (days <= 0) return { text: `in ${hours}h`, due: false };
  return { text: days === 1 ? 'tomorrow' : `in ${days} days`, due: false };
}

interface WordsCardContentProps {
  item: WordEntry;
  flag: string;
  context: WordEntry['contexts'][number] | undefined;
  artistName: string | undefined;
  /** The song or book the line is from */
  sourceName: string | undefined;
  searchQuery: string;
  showLyricLine: boolean;
}

/**
 * A saved word and its IPA (and a +n chip for more IPA) on one line that rolls when it's too long, never cut
 * with "…" (LYR-178)
 */
function WordAndIpa({ item, ipa, ipas, searchQuery, dragRef, struck }: { item: WordEntry; ipa: string; ipas: string[]; searchQuery: string; dragRef?: React.MutableRefObject<GestureType | undefined>; struck?: boolean }) {
  return (
    <RollingText fadeColor={Colors.surface} dragRef={dragRef}>
      <HighlightedText text={item.word} query={searchQuery} style={struck ? [styles.wordsWord, styles.wordStruck] : styles.wordsWord} />
      {!!ipa && <HighlightedText text={ipa} query={searchQuery} style={styles.wordsIpa} />}
      {ipas.length > 1 && (
        <View style={styles.moreChip} accessibilityLabel={`${ipas.length - 1} more IPA`}>
          <Text style={styles.moreChipText}>+{ipas.length - 1}</Text>
        </View>
      )}
    </RollingText>
  );
}

/** A web table row that folds to nothing when its Undo wait ends (LYR-188): its height and opacity ease to 0 */
function FoldingRow({ folding, ms, children }: { folding: boolean; ms: number; children: React.ReactNode }) {
  const height = useRef(0);
  const [phase, setPhase] = useState<'idle' | 'start' | 'end'>('idle');
  useEffect(() => {
    if (!folding) return setPhase('idle');
    // Reduced motion: no fold, the row just goes when the word does
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setPhase('start');
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setPhase('end')));
    return () => cancelAnimationFrame(frame);
  }, [folding]);
  if (phase === 'idle') return <View onLayout={(e) => { height.current = e.nativeEvent.layout.height; }}>{children}</View>;
  return (
    <View
      style={[
        { overflow: 'hidden', height: phase === 'start' ? height.current : 0, opacity: phase === 'start' ? 1 : 0 },
        { transitionProperty: 'height, opacity', transitionDuration: `${ms}ms`, transitionTimingFunction: 'ease' } as any,
      ]}
    >
      {children}
    </View>
  );
}

/** What a Words card or row shows of a saved word */
function wordsDetails(item: WordEntry, context: WordEntry['contexts'][number] | undefined) {
  const ipas = splitIpas(item.pronunciation);
  const ipa = displayIpa(item.pronunciation);
  const meaning = context?.definition || item.contexts?.find((c) => c.definition)?.definition || item.definitions?.[0]?.text;
  const partOfSpeech = context?.partOfSpeech ?? item.contexts?.find((c) => c.partOfSpeech)?.partOfSpeech;
  const line = context?.context?.trim();
  // The word in its line: as saved, else one of its merged forms, e.g. jag for jagen
  const lineWord = line ? [item.word, ...(item.forms ?? [])].find((w) => findSearchMatches(line, w).length > 0) : undefined;
  const sourceIcon: 'book' | 'musical-note' | 'chatbubble-ellipses' = isSnippetBookId(context?.bookId) ? 'chatbubble-ellipses' : context?.bookId ? 'book' : 'musical-note';
  return { ipas, ipa, meaning, partOfSpeech, line, lineWord, sourceIcon, due: shortDue(item, Date.now()) };
}

/** A book's sentence on Words: three lines at most, around the word (LYR-532) */
function BookSentence({ text, word, style }: { text: string; word: string; style?: object }) {
  const [width, setWidth] = useState(0);
  return (
    <View style={style} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <HighlightedText
        // Before the width is known, as much as a narrow column takes
        text={clipAroundWord(text, word, width ? charsForWidth(width) : 90)}
        query={word}
        style={styles.wordsLineText}
        highlightStyle={styles.wordsLineWord}
        numberOfLines={BOOK_LINE_LIMIT}
      />
    </View>
  );
}

/** Words on wide web: one row across the width, with word + IPA, score, skills, meaning, lyric line, song and next quiz in columns */
function WordsRowContent({ item, flag, context, artistName, sourceName, searchQuery, showLyricLine, skills, levelColumn, onDelete, rowUndo }: WordsCardContentProps & { skills: TableSkills | null; levelColumn: boolean; onDelete?: () => void; rowUndo?: RowUndo }) {
  const { ipas, ipa, meaning, partOfSpeech, line, lineWord, sourceIcon, due } = wordsDetails(item, context);
  const cols = wordsTableColumns(showLyricLine, skills);
  const pending = !!rowUndo;
  // A deleted word's cells fade while its Undo shows
  const width = (w: number | 'flex' | null) => [w === 'flex' ? styles.rowFlex : { width: w ?? 0 }, pending && styles.rowPending];
  const song = !!line && !!sourceName && (
    <View style={styles.rowSong}>
      <Ionicons name={sourceIcon} size={11} color={Colors.textMuted} />
      <Text style={styles.wordsSong}>
        {sourceName}{artistName ? ` · ${artistName}` : ''}
      </Text>
    </View>
  );
  return (
    <View
      style={styles.rowWrap}
      {...(pending ? { onPointerEnter: () => rowUndo.onHover(item.id, true), onPointerLeave: () => rowUndo.onHover(item.id, false) } : {})}
    >
      <View style={[styles.rowCell, width(cols.word)]}>
        {!!flag && <Text style={styles.wordsEmoji}>{flag}</Text>}
        <WordAndIpa item={item} ipa={ipa} ipas={ipas} searchQuery={searchQuery} struck={pending} />
      </View>
      {levelColumn && (
        <View style={[styles.rowCell, width(cols.level)]}>
          <WordLevelPill word={item.word} language={item.language} forms={item.forms} />
        </View>
      )}
      <View style={[styles.rowCell, width(cols.score)]}>
        <View style={styles.levelPill}>
          <LevelDots item={item} color={getMasteryLevelColor(item.masteryLevel || 'Seen')} />
          <Text style={styles.levelPillText}>{`${wordScore(item)}%`}</Text>
        </View>
      </View>
      {cols.skills && (
        <View style={[styles.rowCell, width(SKILLS_WIDTH[cols.skills])]}>
          <SkillPercents item={item} layout={cols.skills} />
        </View>
      )}
      <View style={[styles.rowCell, width(cols.meaning)]}>
        {!!meaning && <HighlightedText text={meaning} query={searchQuery} style={styles.wordsMeaning} />}
        {!!partOfSpeech && <Text style={styles.wordsPos}>{partOfSpeech}</Text>}
        {!!item.forms?.length && (
          <View style={styles.formsChip} accessibilityLabel={`Also ${item.forms.join(', ')}`}>
            <Text style={styles.formsChipText}>+{item.forms.length}</Text>
          </View>
        )}
      </View>
      {cols.line && (
        <View style={[styles.rowCell, width(cols.line), cols.song === 'under' && styles.rowStacked]}>
          {!!line && (
            sourceIcon === 'book' ? (
              <BookSentence text={line} word={lineWord ?? ''} style={cols.song === 'under' ? styles.sentenceStacked : styles.sentenceRow} />
            ) : (
              <HighlightedText
                text={line}
                query={lineWord ?? ''}
                style={[styles.wordsLineText, cols.song !== 'under' && styles.rowText]}
                highlightStyle={styles.wordsLineWord}
              />
            )
          )}
          {cols.song === 'under' && song}
        </View>
      )}
      {cols.song === 'flex' && <View style={[styles.rowCell, width(cols.song)]}>{song}</View>}
      <View style={[styles.rowCell, styles.rowDue, width(cols.due)]}>
        {due && !pending && <Text style={[styles.rowDueText, due.due && styles.wordsDueNow]} numberOfLines={1}>{due.text}</Text>}
      </View>
      {rowUndo ? (
        // Wider than the trash button, so it reaches over the emptied next-quiz cell and the columns stay put
        <View style={styles.rowUndoSlot}>
          <View style={styles.rowUndoAnchor}>
            <RowUndoButton word={item.word} durationMs={rowUndo.durationMs} paused={rowUndo.paused} onUndo={() => rowUndo.onUndo(item.id)} />
          </View>
        </View>
      ) : onDelete && (
        <Pressable
          onPress={onDelete}
          style={({ hovered, focused }: any) => [styles.rowDelete, (hovered || focused) && styles.rowDeleteActive]}
          accessibilityRole="button"
          accessibilityLabel={`Unsave ${item.word}`}
        >
          {({ hovered, focused }: any) => (
            <Ionicons name="trash-outline" size={18} color={hovered || focused ? Colors.danger : Colors.textMuted} />
          )}
        </Pressable>
      )}
    </View>
  );
}

/** A saved word in the Words list: word, IPA and next quiz; level, meaning and type; then its lyric line */
function WordsCardContent({ item, flag, context, artistName, sourceName, searchQuery, showLyricLine, wordDragRef, showSkills }: WordsCardContentProps & { showSkills?: boolean; wordDragRef?: React.MutableRefObject<GestureType | undefined> }) {
  const { ipas, ipa, meaning, partOfSpeech, line, lineWord, sourceIcon, due } = wordsDetails(item, context);
  const level = item.masteryLevel || 'Seen';
  return (
    <View>
      <View style={styles.wordsTop}>
        {!!flag && <Text style={styles.wordsEmoji}>{flag}</Text>}
        <WordAndIpa item={item} ipa={ipa} ipas={ipas} searchQuery={searchQuery} dragRef={wordDragRef} />
        {due && <Text style={[styles.wordsDue, due.due && styles.wordsDueNow]}>{due.text}</Text>}
      </View>
      <View style={[styles.wordsMeaningRow, showSkills && styles.wordsMeaningRowWrap]}>
        <View style={styles.levelPill}>
          <LevelDots item={item} color={getMasteryLevelColor(level)} />
          <Text style={styles.levelPillText}>{`${wordScore(item)}%`}</Text>
        </View>
        {!!meaning && <HighlightedText text={meaning} query={searchQuery} style={styles.wordsMeaning} />}
        {!!partOfSpeech && <Text style={styles.wordsPos}>{partOfSpeech}</Text>}
        {!!item.forms?.length && (
          <View style={styles.formsChip} accessibilityLabel={`Also ${item.forms.join(', ')}`}>
            <Text style={styles.formsChipText}>+{item.forms.length} {item.forms.length === 1 ? 'form' : 'forms'}</Text>
          </View>
        )}
        {showSkills && <SkillPercents item={item} layout="line" />}
        {/* A card's level sits at the far right of this line; a table row's stays beside its word */}
        <View style={styles.wordsCefr}>
          <WordLevelPill word={item.word} language={item.language} forms={item.forms} />
        </View>
      </View>
      {showLyricLine && !!line && (
        <View style={styles.wordsLine}>
          {sourceIcon === 'book' ? (
            <BookSentence text={line} word={lineWord ?? ''} />
          ) : (
            <HighlightedText
              text={line}
              query={lineWord ?? ''}
              style={styles.wordsLineText}
              highlightStyle={styles.wordsLineWord}
              numberOfLines={2}
            />
          )}
          {!!sourceName && (
            <View style={styles.wordsSongRow}>
              <Ionicons name={sourceIcon} size={11} color={Colors.textMuted} />
              <Text style={styles.wordsSong}>
                {sourceName}{artistName ? ` · ${artistName}` : ''}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const webWordBreak = Platform.OS === 'web' ? ({ wordBreak: 'break-word' } as object) : {};

/**
 * The score pill's dot in the word's level color, or one dot per meaning in each meaning's own
 * Meaning level color for a word with several meanings (LYR-80)
 */
function LevelDots({ item, color }: { item: WordEntry; color: string }) {
  const senses = meaningScores(item);
  if (!senses.length) return <View style={[styles.levelDot, { backgroundColor: color }]} />;
  return (
    <View style={styles.levelDots} accessible accessibilityLabel={`${senses.length} meanings`}>
      {senses.map((s) => (
        <View key={s.key} style={[styles.levelDot, { backgroundColor: getMasteryLevelColor(scoreLevel(s.points)) }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cardRow: {
    borderRadius: 0,
    borderWidth: 0,
    borderBottomWidth: 1,
    marginBottom: 0,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowDelete: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  rowPending: { opacity: 0.4 },
  rowUndoSlot: { width: 32, height: 34, marginLeft: 8 },
  rowUndoAnchor: { position: 'absolute', right: 0, top: 0 },
  wordStruck: { textDecorationLine: 'line-through' },
  rowDeleteActive: { backgroundColor: 'rgba(229,72,77,0.12)' },
  rowCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    overflow: 'hidden',
  },
  rowText: { flexShrink: 1 },
  sentenceRow: { flex: 1, minWidth: 0 },
  sentenceStacked: { alignSelf: 'stretch' },
  rowStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
  rowSong: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  rowFlex: {
    flex: 1,
  },
  rowDue: {
    justifyContent: 'center',
  },
  rowDueText: {
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  wordsTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wordsEmoji: {
    fontSize: 18,
  },
  wordsWord: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  wordsIpa: {
    flexShrink: 1,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  moreChip: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: Radius.badge, backgroundColor: 'rgba(108,92,231,0.18)' },
  moreChipText: {
    fontSize: 10.5,
    color: Colors.primaryLight,
  },
  wordsDue: {
    marginLeft: 'auto',
    paddingLeft: 6,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  wordsDueNow: {
    color: Colors.warning,
    fontWeight: '700',
  },
  wordsMeaningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  wordsMeaningRowWrap: { flexWrap: 'wrap', rowGap: 6 },
  wordsCefr: { marginLeft: 'auto' },
  levelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: Colors.surfaceLight,
  },
  levelDots: { flexDirection: 'row', gap: 3 },
  levelDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  levelPillText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  wordsMeaning: {
    flexShrink: 1,
    fontSize: 14,
    color: '#D9D9E8',
  },
  wordsPos: {
    fontSize: 12,
    fontStyle: 'italic',
    color: Colors.textMuted,
  },
  wordsLine: {
    marginTop: 7,
    paddingLeft: 8,
    borderLeftWidth: 2,
    borderLeftColor: Colors.border,
  },
  wordsLineText: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
  },
  wordsLineWord: {
    color: Colors.text,
    fontWeight: '700',
  },
  wordsSongRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  wordsSong: {
    flexShrink: 1,
    fontSize: 11,
    color: Colors.textMuted,
  },
  wordActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  listen: { minHeight: 36, flexGrow: 1 },
  lookUp: { flexGrow: 1 },
  lookUpButton: { ...ui.buttonCompact, flexGrow: 1 },
  // Its fill is drawn behind it, so it can grow out of the guess's Check (LYR-537)
  lookUpClear: { backgroundColor: 'transparent' },
  lookUpText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    alignSelf: 'stretch',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardWords: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  cardWide: {
    flex: 1,
  },
  cardInSheet: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    paddingTop: 0,
    paddingBottom: 4,
    marginBottom: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  title: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
    rowGap: 8,
  },
  levelPicker: {
    marginTop: 10,
  },
  titleWordText: {
    ...webWordBreak,
    flexShrink: 1,
    fontSize: 22,
    fontWeight: '700',
    color: Colors.text,
  },
  sheetBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sheetBarEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: -6,
  },
  headerToolsInBar: {
    marginTop: 0,
    marginRight: 0,
  },
  headerTools: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -6,
    marginRight: -6,
  },
  toolButton: {
    padding: 6,
  },
  compoundText: {
    marginTop: 4,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  ipaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  // Plain RN Text inside the word's text, since the app's Text leaves the weight to inherit, which would make it bold
  ipaBoxes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  ipaBox: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ipaBoxTag: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: Colors.textMuted,
  },
  ipaBoxUsed: {
    borderColor: Colors.primary,
  },
  ipaBoxText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  ipaBoxTextUsed: {
    color: Colors.text,
  },
  ipaInline: {
    color: Colors.textSecondary,
    fontSize: 15,
    fontFamily: 'GoogleSans',
    fontWeight: 'normal',
  },
  formsChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.badge, backgroundColor: Colors.surfaceLight },
  formsChipText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
});
