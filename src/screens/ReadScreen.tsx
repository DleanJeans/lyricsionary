import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, TouchableOpacity, View, type ViewToken } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import ScreenWrapper from '../components/ScreenWrapper';
import { Text } from '../components/Text';
import { renderLyricLine } from '../components/LyricLineWords';
import WordLookupScreen from './WordLookupScreen';
import TappedWordCard from '../components/TappedWordCard';
import LemmaMergeHint from '../components/LemmaMergeHint';
import Toast from '../components/Toast';
import WordSheet from '../components/WordSheet';
import { Colors } from '../constants/theme';
import { useIsWide } from '../hooks/useLayout';
import { useBooks } from '../store/useBooks';
import { makeIgnoredWordChecker, useStore } from '../store/useStore';
import { loadBookText } from '../services/bookText';
import { hostLookupWhile, openWordDetails, useEmbeddedLookup } from '../navigation/embeddedLookup';
import { ctxForWords } from '../utils/lineLanguage';
import { makeKnownListChecker } from '../utils/knownList';
import { buildKnownGermanWords, getCompoundParts } from '../languages/german/compounds';
import { pickWordContext } from '../utils/meaningDisplay';
import { fittingMeaning } from '../utils/fittingMeaning';
import { peekWiktionaryDefinitions } from '../utils/wiktionary';
import { cleanLyricWord, isTappableLyric } from '../utils/cleanLyrics';
import { findSavedWord } from '../utils/wordForms';
import { loadPreloadedIpa } from '../utils/preloadedIpa';
import type { WordLookups } from '../utils/lineLookups';
import type { BookText, RootTabParamList, WordEntry } from '../types';
import { bookLineIndex, sentencePlace } from '../utils/books/place';
import BookCover from '../components/BookCover';
import { useBookPreload } from '../hooks/useBookPreload';
import { useNativeLanguages } from '../utils/nativeLanguages';

/**
 * Books mode's reader, in Learn's place (LYR-187): one chapter at a time, each sentence drawn by Learn's line
 * code (renderLyricLine) so words have their level's color and their meaning and IPA above, flowing into
 * paragraphs like a page. Tapping a word opens Word Details with its sentence as the context, from this book.
 */
export default function ReadScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootTabParamList, 'Read'>>();
  const isWide = useIsWide();
  const books = useBooks((s) => s.books);
  const currentBookId = useBooks((s) => s.currentBookId);
  const openBook = useBooks((s) => s.openBook);
  const setPosition = useBooks((s) => s.setPosition);
  const bookId = route.params?.bookId ?? currentBookId ?? undefined;
  const book = books.find((b) => b.id === bookId);

  const [text, setText] = useState<BookText | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chapter, setChapter] = useState(book?.position.chapter ?? 0);
  const [chapterListOpen, setChapterListOpen] = useState(false);
  const [selected, setSelected] = useState<{ word: string; line: number; occurrence: number } | null>(null);
  const [visible, setVisible] = useState<{ from: number; to: number } | null>(null);
  const listRef = useRef<FlatList<string[]>>(null);
  const scrollTarget = useRef<number | null>(null);

  // The book named in the address or by Books becomes the current one
  useEffect(() => {
    if (route.params?.bookId && route.params.bookId !== currentBookId && books.some((b) => b.id === route.params?.bookId)) {
      openBook(route.params.bookId);
    }
  }, [route.params?.bookId, currentBookId, books, openBook]);

  // The text, read once per book; the reader opens where it was left, or at the place asked for
  useEffect(() => {
    if (!bookId) return;
    let cancelled = false;
    setText(null);
    setLoadError(null);
    loadBookText(bookId)
      .then((loaded) => {
        if (cancelled) return;
        if (!loaded) setLoadError("This book's text isn't on this device.");
        setText(loaded);
      })
      .catch((e) => !cancelled && setLoadError(`The book couldn't be opened: ${e instanceof Error ? e.message : String(e)}`));
    return () => {
      cancelled = true;
    };
  }, [bookId]);
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!book || !text || openedFor.current === `${book.id}:${route.params?.openKey ?? ''}`) return;
    openedFor.current = `${book.id}:${route.params?.openKey ?? ''}`;
    const at = route.params?.at ?? book.position;
    setChapter(Math.min(at.chapter, text.chapters.length - 1));
    scrollTarget.current = at.paragraph;
  }, [book, text, route.params?.at, route.params?.openKey]);

  const paragraphs = text?.chapters[chapter]?.paragraphs ?? [];
  const languages = book?.languages ?? [];

  // Learn's display settings, so the reader looks like a song in Learn
  const words = useStore((s) => s.words);
  const fontSize = useStore((s) => s.fontSize);
  const setFontSize = useStore((s) => s.setFontSize);
  const showIpa = useStore((s) => s.showIpa);
  const showIpaBrackets = useStore((s) => s.showIpaBrackets);
  const showEmoji = useStore((s) => s.showEmoji);
  const showMeaning = useStore((s) => s.showMeaning);
  const showMasteryLevelColors = useStore((s) => s.showMasteryLevelColors);
  const quietKnownWords = useStore((s) => s.quietKnownWords);
  const highlightNewWords = useStore((s) => s.highlightNewWords);
  const wideWordSpacing = useStore((s) => s.wideWordSpacing);
  const annotationGap = useStore((s) => s.annotationGap);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const knownLists = useStore((s) => s.knownLists);
  const compoundSplits = useStore((s) => s.compoundSplits);

  const [cacheLoaded, setCacheLoaded] = useState(false);
  useEffect(() => {
    void loadPreloadedIpa().then(() => setCacheLoaded(true));
  }, []);

  // Built once for the screen, not once per sentence: a chapter has hundreds
  const ctxFor = useMemo(() => ctxForWords(words), [words]);
  const ctx = useMemo(() => ctxFor(languages), [ctxFor, languages]);
  const isIgnored = useMemo(() => makeIgnoredWordChecker(ignoredWords), [ignoredWords]);
  const isListed = useMemo(() => makeKnownListChecker(knownLists), [knownLists]);
  const lookups = useMemo((): WordLookups => {
    const language = languages[0] || 'unknown';
    const knownGermanWords = buildKnownGermanWords(words);
    return {
      saved: ctx.findSavedEntry,
      entry: ctx.findWordEntry,
      ignored: (candidate) => isIgnored(candidate, language),
      listed: (candidate) => isListed(candidate, language),
      picked: () => false,
      gap: () => undefined,
      compound: (candidate) => getCompoundParts(candidate, compoundSplits, knownGermanWords),
      splits: () => ctx.savedSplitPhrases,
    };
  }, [ctx, languages, words, isIgnored, isListed, compoundSplits]);

  const [nativeLanguages] = useNativeLanguages();
  const preload = useBookPreload({
    nativeLanguages,
    paragraphs,
    visible,
    languages,
    enabled: cacheLoaded && (showIpa || showMeaning) && navigation.isFocused(),
    isSaved: (word) => !!ctx.findSavedEntry(word),
    isQuiet: (word) => quietKnownWords && isListed(word, languages[0] ?? ''),
  });

  // Wide: Word Details opens in a panel on the right, as in Words (openWordDetails picks it)
  const lookupParams = useEmbeddedLookup((s) => s.params);
  useEffect(() => {
    let release = hostLookupWhile('Read', isWide && navigation.isFocused());
    const host = (hosting: boolean) => {
      release();
      release = hostLookupWhile('Read', isWide && hosting);
    };
    const offFocus = navigation.addListener('focus', () => host(true));
    const offBlur = navigation.addListener('blur', () => host(false));
    return () => {
      offFocus();
      offBlur();
      release();
    };
  }, [isWide, navigation]);

  // The sheet over the bottom of the reader, narrow only; closing slides it down before the word is let go of
  const [closingCard, setClosingCard] = useState(false);
  // A word just removed from its card, offered back with Undo for a few seconds
  const [removedWord, setRemovedWord] = useState<WordEntry | null>(null);
  const restoreWord = useStore((s) => s.restoreWord);
  useEffect(() => {
    if (!removedWord) return;
    const timer = setTimeout(() => setRemovedWord(null), 5000);
    return () => clearTimeout(timer);
  }, [removedWord]);
  const selectedEntry = selected ? findSavedWord(words, selected.word, languages[0] ?? '') : undefined;
  const selectedSentence = selected ? paragraphs[Math.floor(selected.line / 1000)]?.[selected.line % 1000] : undefined;
  const cardBook = book && selected ? { bookId: book.id, bookTitle: book.title, bookAt: sentencePlace(chapter, Math.floor(selected.line / 1000), selected.line % 1000) } : undefined;

  const pressWord = useCallback(
    (paragraph: number, sentence: number, tapped: string, occurrence: number) => {
      if (!book) return;
      const cleaned = cleanLyricWord(tapped);
      if (!cleaned || !isTappableLyric(cleaned)) return;
      setSelected({ word: cleaned, line: bookLineIndex(paragraph, sentence), occurrence });
      const saved = findSavedWord(useStore.getState().words, cleaned, languages[0] ?? '');
      // Narrow: the word opens in the sheet (as in a song's Learn), whose Look up button opens Word Details.
      // Wide: Word Details opens in the right panel at once
      if (!isWide) {
        setClosingCard(false);
        return;
      }
      openWordDetails(
        {
          word: cleaned,
          wordId: saved?.id,
          lyricsLine: paragraphs[paragraph]?.[sentence],
          originalLanguages: languages,
          source: 'Learn',
          occurrence,
          bookId: book.id,
          bookTitle: book.title,
          bookAt: sentencePlace(chapter, paragraph, sentence),
        },
        { navigation },
      );
    },
    [book, chapter, isWide, languages, navigation, paragraphs],
  );

  const settings = { fontSize, showIpa, showIpaBrackets, showEmoji, showMeaning, showMasteryLevelColors, quietKnownWords, highlightNewWords, wideWordSpacing, annotationGap };

  const renderParagraph = ({ item, index }: { item: string[]; index: number }) => (
    <View style={[styles.paragraph, { marginBottom: fontSize * 0.9 }]}>
      {item.map((sentence, s) => (
        <React.Fragment key={s}>
          {s > 0 && <View style={{ width: fontSize * 0.3 }} />}
          {renderLyricLine({
            text: sentence,
            lineIndex: bookLineIndex(index, s),
            lineLanguages: languages,
            wordLanguagesOf: () => languages,
            ctx,
            lookups,
            findWordContext: (entry, line, at) => pickWordContext(entry.contexts, undefined, line, at),
            fittingMeaning: (entry, wordCtx) => fittingMeaning(entry, wordCtx, undefined, peekWiktionaryDefinitions(entry.word, entry.language) ?? []),
            settings,
            flagsOn: false,
            selectedWord: selected?.word ?? null,
            selectedLineIndex: selected?.line ?? null,
            selectedOccurrence: selected?.occurrence ?? 1,
            isPreloadPending: preload.isPending,
            onWordPress: (word, occurrence) => pressWord(index, s, word, occurrence),
            inline: true,
          })}
        </React.Fragment>
      ))}
    </View>
  );

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const indexes = viewableItems.map((v) => v.index).filter((i): i is number => i !== null);
    if (!indexes.length) return;
    setVisible({ from: Math.min(...indexes), to: Math.max(...indexes) });
  }).current;

  // The place is saved as the reader scrolls: the first paragraph on screen
  const currentBook = useRef(book);
  currentBook.current = book;
  useEffect(() => {
    if (!visible || !currentBook.current || scrollTarget.current !== null) return;
    setPosition(currentBook.current.id, { chapter, paragraph: visible.from });
  }, [visible, chapter, setPosition]);

  // Goes to the paragraph the book was left at, once the chapter's paragraphs are drawn
  useEffect(() => {
    const target = scrollTarget.current;
    if (target === null || !paragraphs.length) return;
    const timer = setTimeout(() => {
      scrollTarget.current = null;
      if (target > 0 && target < paragraphs.length) listRef.current?.scrollToIndex({ index: target, animated: false });
    }, 50);
    return () => clearTimeout(timer);
  }, [paragraphs, chapter]);

  const goToChapter = (next: number) => {
    if (!text || next < 0 || next >= text.chapters.length) return;
    setChapter(next);
    setSelected(null);
    setVisible(null);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    if (book) setPosition(book.id, { chapter: next, paragraph: 0 });
  };

  if (!book) {
    return (
      <ScreenWrapper>
        <View style={styles.center}>
          <Ionicons name="library-outline" size={40} color={Colors.textMuted} />
          <Text style={styles.emptyText}>No book open. Pick one in Books.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.navigate('Books')}>
            <Text style={styles.primaryText}>Go to Books</Text>
          </TouchableOpacity>
        </View>
      </ScreenWrapper>
    );
  }

  const chapterTitle = text?.chapters[chapter]?.title ?? book.chapters[chapter]?.title ?? `Chapter ${chapter + 1}`;
  const chapterCount = text?.chapters.length ?? book.chapters.length;

  return (
    <ScreenWrapper row>
      <View style={styles.main}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <BookCover book={book} width={34} />
            <Text style={[styles.title, styles.titleText]}>{book.title}</Text>
          </View>
          <View style={styles.controls}>
            <TouchableOpacity style={styles.iconButton} onPress={() => goToChapter(chapter - 1)} disabled={chapter === 0} accessibilityLabel="Previous chapter">
              <Ionicons name="chevron-back" size={18} color={chapter === 0 ? Colors.textMuted : Colors.text} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.chapterButton} onPress={() => setChapterListOpen(true)} accessibilityLabel="Chapters">
              <Text style={styles.chapterText}>{`${chapterTitle} · ${chapter + 1}/${chapterCount}`}</Text>
              <Ionicons name="chevron-down" size={14} color={Colors.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} onPress={() => goToChapter(chapter + 1)} disabled={chapter >= chapterCount - 1} accessibilityLabel="Next chapter">
              <Ionicons name="chevron-forward" size={18} color={chapter >= chapterCount - 1 ? Colors.textMuted : Colors.text} />
            </TouchableOpacity>
            <View style={styles.spacer} />
            <TouchableOpacity style={styles.iconButton} onPress={() => setFontSize(fontSize - 2)} accessibilityLabel="Smaller text">
              <Text style={styles.fontButton}>A-</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} onPress={() => setFontSize(fontSize + 2)} accessibilityLabel="Bigger text">
              <Text style={styles.fontButton}>A+</Text>
            </TouchableOpacity>
          </View>
        </View>

        {loadError ? (
          <View style={styles.center}>
            <Text style={styles.emptyText}>{loadError}</Text>
          </View>
        ) : !text ? (
          <View style={styles.center}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={paragraphs}
            keyExtractor={(_, i) => `${chapter}:${i}`}
            renderItem={renderParagraph}
            extraData={[lookups, selected, preload.version, fontSize, showIpa, showMeaning, showEmoji, showMasteryLevelColors, highlightNewWords, quietKnownWords]}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={{ itemVisiblePercentThreshold: 10, minimumViewTime: 250 }}
            initialNumToRender={8}
            windowSize={7}
            onScrollToIndexFailed={({ index, averageItemLength }) => {
              listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
              setTimeout(() => listRef.current?.scrollToIndex({ index, animated: false }), 100);
            }}
            contentContainerStyle={styles.listContent}
            ListFooterComponent={
              chapter < chapterCount - 1 ? (
                <TouchableOpacity style={styles.nextChapter} onPress={() => goToChapter(chapter + 1)}>
                  <Text style={styles.primaryText}>{`Next chapter: ${text.chapters[chapter + 1]?.title ?? chapter + 2}`}</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.endText}>The end</Text>
              )
            }
          />
        )}
      </View>

      {!isWide && selected && (
        <WordSheet resetKey={selected.word} closing={closingCard} onClosed={() => setSelected(null)} onClose={() => setClosingCard(true)}>
          {selectedEntry && <LemmaMergeHint entry={selectedEntry} compact />}
          <TappedWordCard
            word={selected.word}
            entry={selectedEntry ?? null}
            book={cardBook}
            lyricsLine={selectedSentence}
            originalLanguages={languages}
            occurrence={selected.occurrence}
            ignoreLanguage={languages[0] || 'unknown'}
            onClose={() => setClosingCard(true)}
            onRemoved={(entry) => {
              setSelected(null);
              setRemovedWord(entry);
            }}
            onLowercased={(kept) => setSelected((prev) => (prev ? { ...prev, word: kept.word } : prev))}
          />
        </WordSheet>
      )}

      {removedWord && (
        <View style={styles.toastStack} pointerEvents="box-none">
          <Toast
            message={<>Removed<Text style={{ fontWeight: 'bold' }}> {removedWord.word}</Text></>}
            onUndo={() => {
              void restoreWord(removedWord);
              setRemovedWord(null);
            }}
          />
        </View>
      )}

      {isWide && lookupParams && (
        <View style={styles.lookupPanel}>
          <WordLookupScreen embedded />
        </View>
      )}

      <Modal visible={chapterListOpen} transparent animationType="fade" onRequestClose={() => setChapterListOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setChapterListOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Chapters</Text>
            <ScrollView>
              {(text?.chapters ?? []).map((c, i) => (
                <TouchableOpacity
                  key={i}
                  style={[styles.chapterRow, i === chapter && styles.chapterRowOn]}
                  onPress={() => {
                    setChapterListOpen(false);
                    goToChapter(i);
                  }}
                >
                  <Text style={[styles.chapterRowText, i === chapter && styles.chapterRowTextOn]}>{`${i + 1}. ${c.title}`}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  toastStack: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' },
  main: { flex: 1, minWidth: 0 },
  header: { gap: 8, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleText: { flex: 1, minWidth: 0 },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  iconButton: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: Colors.surface },
  chapterButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 8, backgroundColor: Colors.surface, flexShrink: 1 },
  chapterText: { color: Colors.textSecondary, fontSize: 14, flexShrink: 1 },
  fontButton: { color: Colors.text, fontSize: 14, fontWeight: '600' },
  spacer: { flex: 1 },
  paragraph: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  listContent: { paddingBottom: 80, maxWidth: 820 },
  nextChapter: { alignSelf: 'center', backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center', marginTop: 12 },
  endText: { textAlign: 'center', color: Colors.textMuted, marginTop: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyText: { color: Colors.textSecondary, fontSize: 15, textAlign: 'center' },
  primaryButton: { backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  primaryText: { color: Colors.white, fontWeight: '600', fontSize: 15 },
  lookupPanel: { width: 440, marginLeft: 16, marginRight: -16, borderLeftWidth: 1, borderLeftColor: Colors.border },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
  sheet: { maxHeight: '80%', width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: Colors.surface, borderRadius: 16, padding: 16, gap: 8 },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: Colors.text, marginBottom: 4 },
  chapterRow: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8 },
  chapterRowOn: { backgroundColor: Colors.surfaceLight },
  chapterRowText: { color: Colors.textSecondary, fontSize: 15 },
  chapterRowTextOn: { color: Colors.text, fontWeight: '600' },
});
