import React, { useEffect, useMemo, useState } from 'react';
import { useStore, makeIgnoredWordChecker } from '../store/useStore';
import type { Song, WordEntry } from '../types';
import { cleanLyricWord, isTappableLyric } from '../utils/cleanLyrics';
import { findWordOccurrences } from '../utils/wordOccurrences';
import { loadPreloadedIpa } from '../utils/preloadedIpa';
import { makeKnownListChecker } from '../utils/knownList';
import { buildKnownGermanWords, getCompoundParts } from '../languages/german/compounds';
import { ctxForWords, lineLanguagesOf, wordLanguagesOf, type LineLanguageCache } from '../utils/lineLanguage';
import { isMultilingualSong } from '../utils/lineFlags';
import { lineIgnoreKey } from '../utils/ignoredLines';
import { pickWordContext } from '../utils/meaningDisplay';
import { fittingMeaning } from '../utils/fittingMeaning';
import { peekWiktionaryDefinitions } from '../utils/wiktionary';
import type { WordLookups } from '../utils/lineLookups';
import { lineWordsOf } from '../utils/lineWords';
import { renderLyricLine } from './LyricLineWords';
import { useShallow } from 'zustand/react/shallow';
import { useBookSettings } from '../store/useBookSettings';
import { lineDisplaySettings } from '../utils/books/readSettings';

interface ContextLyricLineProps {
  line: string;
  /** The word the Look Up page is about, marked in the line */
  word?: string;
  /** Which time the word is in the line, when it's there more than once */
  occurrence?: number;
  /** The line's song: its languages (and each line's), its ignored lines and its saved contexts */
  song?: Pick<Song, 'id' | 'originalLanguages' | 'originalLyrics' | 'lineLanguages' | 'translations' | 'ignoredLines'>;
  /** The languages to find saved words and preloaded IPA in, when the song isn't known */
  languages?: string[];
  /** The line's translation, which picks the meanings shown above its words */
  translation?: string;
  fontSize?: number;
  /** A word other than the current one was tapped: its spelling and which time it is in the line */
  onWordPress?: (word: string, occurrence: number) => void;
  /** The current word again, when it's in the line more than once, was tapped */
  onOccurrencePress?: (occurrence: number) => void;
  /** Overrides Learn's settings for what shows above the words: IPA, and meanings with their emoji (Review's speaking quiz, LYR-201) */
  showIpa?: boolean;
  showMeanings?: boolean;
  /** A token in the line that stands for a blanked-out word, drawn as the gap */
  gapToken?: string;
  centered?: boolean;
  /** Tighter rows (LYR-201): a row's height as a multiple of the font size, and no room kept for meanings not shown */
  lineHeightRatio?: number;
  annotationRoom?: boolean;
  /** The line is from a book: IPA, meanings and the rest above the words follow Book settings, not Learn's (LYR-226) */
  fromBook?: boolean;
}

/**
 * A song line in a Look Up context card, drawn by the same code as Learn's lyrics (renderLyricLine): each
 * word in its level's color with its emoji, meaning and IPA above, the page's word selected as in Learn, and
 * every other word tapping through to its own page
 */
export default function ContextLyricLine({
  line,
  word,
  occurrence = 1,
  song,
  languages,
  translation,
  fontSize = 16,
  onWordPress,
  onOccurrencePress,
  showIpa: ipaShown,
  showMeanings,
  gapToken,
  centered,
  lineHeightRatio,
  annotationRoom,
  fromBook,
}: ContextLyricLineProps) {
  const words = useStore((s) => lineWordsOf(s.words));
  const learnDisplay = useStore(useShallow((s) => ({
    showIpa: s.showIpa, showIpaBrackets: s.showIpaBrackets, showEmoji: s.showEmoji, showMeaning: s.showMeaning,
    showMasteryLevelColors: s.showMasteryLevelColors, quietKnownWords: s.quietKnownWords,
    highlightNewWords: s.highlightNewWords, wideWordSpacing: s.wideWordSpacing, annotationGap: s.annotationGap, framePadding: s.framePadding,
  })));
  const bookDisplay = useBookSettings(useShallow((s) => ({
    showIpa: s.showIpa, showIpaBrackets: s.showIpaBrackets, showEmoji: s.showEmoji, showMeaning: s.showMeaning,
    showMasteryLevelColors: s.showMasteryLevelColors, quietKnownWords: s.quietKnownWords,
    highlightNewWords: s.highlightNewWords, wideWordSpacing: s.wideWordSpacing, annotationGap: s.annotationGap, framePadding: s.framePadding,
  })));
  const display = lineDisplaySettings(fromBook, learnDisplay, bookDisplay);
  const { showIpaBrackets, showMasteryLevelColors, quietKnownWords, highlightNewWords, wideWordSpacing, annotationGap, framePadding } = display;
  const showIpa = ipaShown ?? display.showIpa;
  const showEmoji = showMeanings ?? display.showEmoji;
  const showMeaning = showMeanings ?? display.showMeaning;
  const showLineFlags = useStore((s) => s.showLineFlags);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const knownLists = useStore((s) => s.knownLists);
  const compoundSplits = useStore((s) => s.compoundSplits);
  const isIgnored = useMemo(() => makeIgnoredWordChecker(ignoredWords), [ignoredWords]);
  const isListed = useMemo(() => makeKnownListChecker(knownLists), [knownLists]);
  // The IPA and meanings preloaded for words not saved are read from the cache, which is read from storage once
  const [, setCacheLoaded] = useState(false);
  useEffect(() => {
    void loadPreloadedIpa().then(() => setCacheLoaded(true));
  }, []);

  const lineSong = useMemo(
    () => song ?? (languages?.length ? { originalLanguages: languages } : undefined),
    [song, languages]
  );
  const ctxFor = useMemo(() => ctxForWords(words), [words]);
  const lineCache = useMemo((): LineLanguageCache => new Map(), [words, lineSong]);
  const lineLanguages = useMemo(
    () => lineLanguagesOf(lineSong, line, words, ctxFor, lineCache) ?? languages,
    [lineSong, line, words, ctxFor, lineCache, languages]
  );

  const lookups = useMemo((): WordLookups => {
    const ctx = ctxFor(lineLanguages);
    const language = lineLanguages?.[0] || 'unknown';
    const knownGermanWords = buildKnownGermanWords(words);
    return {
      saved: ctx.findSavedEntry,
      entry: ctx.findWordEntry,
      ignored: (candidate) => isIgnored(candidate, language, { languages: lineLanguages, line: fromBook ? undefined : line }),
      listed: (candidate) => isListed(candidate, language),
      gap: () => undefined,
      compound: (candidate) => getCompoundParts(candidate, compoundSplits, knownGermanWords),
      splits: () => ctx.savedSplitPhrases,
    };
  }, [ctxFor, lineLanguages, line, fromBook, words, isIgnored, isListed, compoundSplits]);

  // The page's word as Learn's selected word: the occurrence the card is about
  const selected = useMemo(() => {
    if (!word) return null;
    const ranges = findWordOccurrences(line, word);
    return ranges.length ? word : null;
  }, [line, word]);

  const handlePress = (tapped: string, tappedOccurrence: number) => {
    const cleaned = cleanLyricWord(tapped);
    if (!cleaned || !isTappableLyric(cleaned)) return;
    if (word && cleaned.toLowerCase() === word.toLowerCase()) {
      if (tappedOccurrence !== occurrence) onOccurrencePress?.(tappedOccurrence);
      return;
    }
    onWordPress?.(cleaned, tappedOccurrence);
  };

  return (
    <>
      {renderLyricLine({
        text: line,
        lineIndex: 0,
        lineLanguages,
        wordLanguagesOf: (text, candidate) => wordLanguagesOf(lineSong, text, candidate, words, ctxFor, lineCache) ?? lineLanguages,
        ctx: ctxFor(lineLanguages),
        lookups,
        lineTranslation: translation?.split('\n').filter(Boolean).join(' / '),
        findWordContext: (entry: WordEntry, text: string, at?: number) => pickWordContext(entry.contexts, song?.id, text, at),
        fittingMeaning: (entry, ctx) =>
          fittingMeaning(entry, ctx, translation, peekWiktionaryDefinitions(entry.word, entry.language) ?? []),
        settings: { fontSize, showIpa, showIpaBrackets, showEmoji, showMeaning, showMasteryLevelColors, quietKnownWords, highlightNewWords, wideWordSpacing, annotationGap, framePadding },
        flagsOn: !!showLineFlags && isMultilingualSong(lineSong),
        selectedWord: selected,
        selectedLineIndex: selected ? 0 : null,
        selectedOccurrence: occurrence,
        ignoredLine: !!song?.ignoredLines?.includes(lineIgnoreKey(line)),
        onWordPress: onWordPress || onOccurrencePress ? handlePress : undefined,
        gapToken,
        centered,
        lineHeightRatio,
        annotationRoom,
      })}
    </>
  );
}
