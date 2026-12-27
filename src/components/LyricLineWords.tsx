import React, { type ReactElement, type ReactNode } from 'react';
import { spaceBetween } from '../utils/frameGeometry';
import { ActivityIndicator, I18nManager, type LayoutChangeEvent, Platform, Pressable, StyleSheet, type TextStyle, View, Text as SpanText } from 'react-native';
import { webHoldProps } from '../utils/webHold';
import { Text } from './Text';
import { getFlagForLanguage } from '../constants/languages';
import { Colors, getMasteryLevelColor, Tint } from '../constants/theme';
import type { BookTextSpan, WordEntry } from '../types';
import { spanFont, spanOver } from '../utils/books/paragraphLook';
import type { LangCtx } from '../utils/langCtx';
import type { WordLookups } from '../utils/lineLookups';
import type { WordPicks } from '../utils/wordPicks';
import PickInk, { SaidBand, WordOutline } from './PickInk';
import { lineFlagRuns, runFlagBox } from '../utils/lineFlags';
import { cleanLyricWord, splitEdgePunctuation, splitLyricTokens } from '../utils/cleanLyrics';
import { formatIpa } from '../utils/ipaDisplay';
import { firstIpa } from '../utils/ipaList';
import { knownListQuiet, meaningAbove, meaningQuiet, splitPhraseMeaning, unsavedMeaningAbove } from '../utils/meaningDisplay';
import type { PartOfSpeech } from '../utils/partOfSpeech';
import { getCompoundParts, joinCompoundIpa } from '../languages/german/compounds';
import { groupCjkTokens, groupSpacedWords, isCjkWord } from '../utils/cjkWords';
import { addStressMark, removeStressMarks } from '../languages/russian';
import { getPreloadedIpa, getPreloadedWord } from '../utils/preloadedIpa';
import { onlyStartSaved, elisionDisplayParts, hasContractedPrefix, splitElidedPhraseStarts, splitElisionParts } from '../utils/wordTransform';
import { findSplitPhrases, isSplitPhrase } from '../utils/splitPhrases';
import { orderElisionMeanings } from '../languages/french';
import { formIpa } from '../utils/wordForms';

/** The word a token is colored with, in lower case, and which token of the line that is */
type Ink = { word: string; token: number };

/** A word's context in a line (pickWordContext): its emoji, IPA and meaning there */
export type LineWordContext = {
  emoji?: string;
  ipa?: string;
  definition?: string;
  partOfSpeech?: PartOfSpeech;
  definitionAt?: number;
  hideAbove?: boolean;
} | null;

/** Learn's display settings a line is drawn with */
export interface LyricLineSettings {
  fontSize: number;
  showIpa: boolean;
  showIpaBrackets: boolean;
  showEmoji: boolean;
  showMeaning: boolean;
  showMasteryLevelColors: boolean;
  quietKnownWords: boolean;
  highlightNewWords: boolean;
  wideWordSpacing: boolean;
  annotationGap: number;
  /** How far a selected word's frame stands off it; the default when unset */
  framePadding?: number;
}

/** How a line's words were split up, for a drag across them to find the words it covers */
export interface LyricLineLayout {
  textWords: string[];
  /** Which time each token's word comes up in the line, by token */
  occurrenceMap: Record<number, number>;
  /** Where each token ends in the line */
  tokenEnds: number[];
}

export interface LyricLineInput {
  text: string;
  lineIndex: number;
  /** The languages the line's words are looked up in (lineLanguagesOf) */
  lineLanguages?: string[];
  /** The languages one word of the line is in, its own first in a line that mixes the song's languages */
  wordLanguagesOf: (line: string, word: string) => string[] | undefined;
  /** What the line's languages say about how its words are written */
  ctx: Pick<LangCtx, 'hasFrenchLanguage' | 'hasItalianLanguage' | 'isGermanSong' | 'isStressSong' | 'isRtlSong'>;
  /** The saved, ignored and listed words (Learn notes each answer down to redraw only lines that change) */
  lookups: WordLookups;
  /** The line's translations joined, which pick the meaning shown above a word not saved yet */
  lineTranslation?: string;
  findWordContext: (entry: WordEntry, line: string, occurrence?: number) => LineWordContext;
  /** The meaning above a saved word that fits the line's translation better than the saved one, else null */
  fittingMeaning: (entry: WordEntry, ctx: LineWordContext) => string | null;
  settings: LyricLineSettings;
  /** The line starts with its language's flag and other languages' words are bracketed by theirs */
  flagsOn: boolean;
  selectedWord: string | null;
  selectedLineIndex: number | null;
  selectedOccurrence: number;
  /** A word whose meaning and emoji are kept off the line while its card asks to guess it (LYR-335) */
  hideMeaningOf?: string | null;
  /** An ignored line is plain muted text */
  ignoredLine?: boolean;
  /** The words picked in pick mode and dragged over, which light up without the line being drawn again (LYR-330) */
  picks?: WordPicks<any>;
  /** Drawn under each word, e.g. its CEFR level (LYR-490); '' for the spaces between */
  under?: (word: string, language: string | undefined) => ReactNode;
  /** A word was tapped: the token (or phrase, or elided start) and which time it is in the line */
  onWordPress?: (word: string, occurrence: number, single?: { word: string; occurrence: number }) => void;
  onLongPress?: () => void;
  /** A word was held: where it starts in the line. True when the screen used it, else `onLongPress` runs */
  onWordHold?: (at: number) => boolean;
  onGapPress?: (gap: WordEntry, word: string, occurrence: number) => void;
  /** A tapped word still loading from Wiktionary, which shows a spinner where its IPA goes */
  isLoadingWord?: (cleanedWord: string, occurrence: number) => boolean;
  /** A word's IPA is being preloaded */
  isPreloadPending?: (language: string | undefined, cleanedWord: string) => boolean;
  onWordLayout?: (index: number) => (event: LayoutChangeEvent) => void;
  /** Wraps the drawn line, e.g. in Learn's drag gesture */
  wrap?: (line: ReactElement, layout: LyricLineLayout) => ReactNode;
  /** The line's words flow into the parent's row, e.g. a sentence in a book's paragraph (LYR-187) */
  inline?: boolean;
  /** Inline only: the space between words, drawn by the parent's columnGap instead of the space tokens, so a
   * justified paragraph's lines end on a word (LYR-274) */
  justifyGap?: number;
  /** A token that stands for a quiz's blanked-out word, drawn as the gap, e.g. "_____" in Review's speaking quiz (LYR-201) */
  gapToken?: string;
  /** The voice reading the book is at this line (LYR-419): its words get a band behind them, solid under the one being said */
  said?: boolean;
  /** Raised footnote marks in the line (LYR-314): `at` is how many of its characters come before each */
  notes?: { at: number; label: string; onPress: () => void }[];
  /** What the book prints in italics, bold or small capitals in the line (LYR-358), and whether all of it is bold */
  spans?: BookTextSpan[];
  bold?: boolean;
  /** The Google font a book is read in (LYR-482) */
  fontFamily?: string;
  /** The line's rows are centered, e.g. under Review's centered speaking prompt (LYR-201) */
  centered?: boolean;
  /** A row's height as a multiple of the font size, 1.6 unless set, e.g. tighter in Review's speaking quiz */
  lineHeightRatio?: number;
  /** false leaves no room above the words for meanings that aren't shown, so the rows sit closer */
  annotationRoom?: boolean;
}

/**
 * A lyric line as Learn draws it: each word in its level's color, with its emoji, meaning and IPA above.
 * Learn's lyrics and Look Up's context cards both draw their lines with it, so the two always match.
 */
export function renderLyricLine(input: LyricLineInput): ReactNode {
  const {
    text, lineIndex, lineLanguages, wordLanguagesOf, lookups, lineTranslation, findWordContext, fittingMeaning,
    flagsOn, selectedWord, selectedLineIndex, selectedOccurrence, picks,
    onWordPress, onLongPress, onWordHold, onGapPress, isLoadingWord: isWordLoading, isPreloadPending, onWordLayout,
  } = input;
  const { fontSize, showIpa, showIpaBrackets, showEmoji, showMeaning, showMasteryLevelColors, quietKnownWords, highlightNewWords, wideWordSpacing, annotationGap, framePadding } = input.settings;
  const { hasFrenchLanguage, hasItalianLanguage, isGermanSong, isStressSong, isRtlSong } = input.ctx;
  // How tall a row of words is, and whether each word keeps room above it for a meaning: a quiz's line is tighter (LYR-201)
  const lineH = fontSize * (input.lineHeightRatio ?? 1.6);
  const roomStyle = input.annotationRoom === false ? styles.annotationNone : null;
  const findSavedEntry = lookups.saved as (word: string) => WordEntry | undefined;
  const findWordEntry = lookups.entry as (word: string) => WordEntry | undefined;
  const isIgnoredWord = (word: string, _language: string) => lookups.ignored(word);
  const isListed = lookups.listed;
  const gapEntry = lookups.gap as (word: string) => WordEntry | undefined;
  const compoundPartsOf = lookups.compound as (word: string) => ReturnType<typeof getCompoundParts>;
  const savedSplitPhrases = lookups.splits() as string[];
  // The colored part of a token: drawn by `draw`, and again on its own when the voice comes to it or leaves it
  const inked = (ink: Ink, draw: (said?: boolean) => ReactNode): ReactNode =>
    picks ? <PickInk picks={picks} word={ink.word} line={lineIndex} token={ink.token} draw={draw} /> : draw();
  // The frame around a selected, picked or dragged over word (LYR-463), put in a box that hugs the word's text
  const spaceWidth = fontSize * (wideWordSpacing ? 0.9 : 0.35);
  // `edges`: the punctuation and footnote mark around the word, kept outside the frame
  const outline = (ink: Ink, selected: boolean, edges?: { leading?: string; trailing?: string; textStyle?: TextStyle; part?: number; parts?: number; letters?: string }): ReactNode =>
    picks || selected ? (
      <WordOutline picks={picks} word={ink.word} line={lineIndex} token={ink.token} selected={selected} height={lineH} reach={input.justifyGap ?? spaceWidth} rtl={isRtlSong} padding={framePadding} fontSize={fontSize}
        space={input.justifyGap ?? spaceBetween(fontSize, wideWordSpacing)}
        // Tokens with no space between them, e.g. CJK words or a hyphen and its words
        tightBefore={!!textWords[ink.token - 1]?.trim() || (edges?.part ?? 0) > 0}
        tightAfter={!!textWords[ink.token + 1]?.trim() || (edges?.part ?? 0) < (edges?.parts ?? 1) - 1}
        {...edges} />
    ) : null;
  const hidden = input.hideMeaningOf?.toLowerCase();
  const guessing = (word: string) => !!hidden && word.toLowerCase() === hidden;
  // An ignored line, e.g. English lines in a Portuguese song, is plain muted text: hold it to unignore
  if (input.ignoredLine) {
    return (
      <Text
        onLongPress={onLongPress}
        style={{ ...spanFont(undefined, input.bold, input.fontFamily), fontSize, lineHeight: lineH, color: Colors.textMuted }}
      >
        {text}
      </Text>
    );
  }
  // CJK scripts do not separate words with spaces, so each CJK character is a selectable token, joined
  // back into a word when the characters are a saved word, or the word being selected, e.g. 二人
  // Words written apart join into a saved or selected phrase the same way, e.g. "give up" or yêu thương
  const isSelectedLine = lineIndex === selectedLineIndex;
  const isWord = (candidate: string) => (isSelectedLine && candidate === selectedWord) || !!findSavedEntry(candidate);
  const cjkGrouped = groupCjkTokens(splitLyricTokens(text), isWord);
  const spaced = groupSpacedWords(cjkGrouped, isWord);
  // A phrase can start after an elided start, e.g. aurai l'air of j'aurai l'air
  const textWords = hasFrenchLanguage || hasItalianLanguage ? splitElidedPhraseStarts(spaced, isWord) : spaced;
  const occurrenceMap: Record<number, number> = {};
  const wordCountMap: Record<string, number> = {};
  // How many times each elided start, e.g. j', has come up so far in the line
  const elidedStartCounts: Record<string, number> = {};
  // Where each token ends in the line, so a grown selection knows which occurrence it is
  const tokenEnds: number[] = [];
  let offset = 0;
  textWords.forEach((w, i) => {
    offset += w.length;
    tokenEnds[i] = offset;
    if (!w.trim()) return;
    const cleaned = cleanLyricWord(w);
    if (cleaned) {
      wordCountMap[cleaned.toLowerCase()] = (wordCountMap[cleaned.toLowerCase()] || 0) + 1;
      occurrenceMap[i] = wordCountMap[cleaned.toLowerCase()];
    }
  });
  // Holding a word, where it starts in the line
  const holdAt = (at: number) =>
    onLongPress || onWordHold ? () => { if (!onWordHold?.(at)) onLongPress?.(); } : undefined;
  // What a word does when pressed and held. Web's Text takes no long press, so a hold there is timed by hand
  const touch = (press: (() => void) | undefined, at: number): object =>
    onWordHold && Platform.OS === 'web' ? webHoldProps(press, () => onWordHold(at)) : { onPress: press, onLongPress: holdAt(at) };
  const startOf = (i: number) => tokenEnds[i] - textWords[i].length;
  // A word's font in a book that prints it in italics, bold or small capitals
  const styled = !!(input.spans || input.bold || input.fontFamily);
  const fontOf = (i: number) => (styled ? spanFont(spanOver(input.spans, tokenEnds[i] - textWords[i].length, tokenEnds[i]), input.bold, input.fontFamily) : undefined);
  const tailFont = (i: number) => (styled ? spanFont(spanOver(input.spans, tokenEnds[i] - tails.get(i)!.length, tokenEnds[i]), input.bold, input.fontFamily) : undefined);
  // Each footnote mark follows the word it was written after
  const marksAfter = new Map<number, NonNullable<LyricLineInput['notes']>>();
  for (const note of input.notes ?? []) {
    let token = textWords.findIndex((w, i) => !!w.trim() && tokenEnds[i] >= note.at);
    if (token < 0) token = textWords.length - 1;
    marksAfter.set(token, [...(marksAfter.get(token) ?? []), note]);
  }
  // Punctuation a mark came before in its word, e.g. the ) of trailhead¹): drawn after the mark, in its own font
  const tails = new Map<number, string>();
  for (const [token, notes] of marksAfter) {
    const start = tokenEnds[token] - textWords[token].length;
    const cut = Math.max(...notes.map((note) => note.at)) - start;
    const tail = textWords[token].slice(cut);
    if (cut > 0 && tail && !/[\p{L}\p{N}]/u.test(tail)) tails.set(token, tail);
  }
  // Words of a phrase that sit apart, e.g. hört and auf of hört … auf, show and select as the phrase
  const wordOccurrences = { ...occurrenceMap };
  const splitParts = new Map<number, { phrase: string; part: number }>();
  const splitPartCounts = new Map<string, number>();
  const splitCandidates = isSelectedLine && selectedWord && isSplitPhrase(selectedWord) ? [selectedWord, ...savedSplitPhrases] : savedSplitPhrases;
  for (const hit of splitCandidates.length ? findSplitPhrases(textWords, splitCandidates) : []) {
    hit.indices.forEach((index, part) => {
      splitParts.set(index, { phrase: hit.phrase, part });
      splitPartCounts.set(hit.phrase, hit.indices.length);
      occurrenceMap[index] = hit.occurrence;
    });
  }
  // A multilingual song's line starts with its main language's flag, and a run of words in another of the
  // song's languages is bracketed by small raised flags of it (LYR-70)
  const flagRuns = flagsOn
    ? lineFlagRuns(textWords.map((w) => {
        const cleaned = w.trim() && !CHAIN_HYPHEN.test(w) ? cleanLyricWord(w) : '';
        return cleaned ? (wordLanguagesOf(text, cleaned) ?? lineLanguages)?.[0] : undefined;
      }), lineLanguages?.[0])
    : lineFlagRuns([], undefined);
  const lineFlag = flagsOn && lineLanguages?.[0] ? getFlagForLanguage(lineLanguages[0]) : undefined;
  // The color of the last word drawn, for spaced punctuation after it (French "fait ?" and "fait »")
  let lastWordColor: string | undefined;
  let lastWordInk: Ink | undefined;
  const line = (
    <View
      style={input.inline ? { display: 'contents' } : {
        flexDirection: isRtlSong !== !!I18nManager.isRTL ? 'row-reverse' : 'row',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        justifyContent: input.centered ? 'center' : undefined,
        rowGap: wideWordSpacing ? fontSize * 0.4 : 0,
      }}
    >
      {!!lineFlag && <Text style={[styles.lineFlag, { fontSize: fontSize - 4, lineHeight: lineH }]}>{lineFlag}</Text>}
      {textWords.map((word, i) => {
        // Drawn with the word before it
        if (hyphenAfter(i - 1)) return null;
        const runStart = flagRuns.starts.get(i);
        const runEnd = flagRuns.ends.get(i);
        // A run's flags wrap together with their word, so a flag is never left alone at the end of a line
        if (input.justifyGap !== undefined) {
          if (!word.trim()) return null;
          const drawn = drawWord(word, i);
          // Words with no space between them, e.g. "Ich—" "du", take back the parent's gap
          if (textWords[i + (hyphenAfter(i) ? 2 : 1)]?.trim()) return React.cloneElement(drawn, { style: [drawn.props.style, { marginRight: -input.justifyGap }] });
          return drawn;
        }
        if (!runStart && !runEnd) return <React.Fragment key={i}>{drawWord(word, i)}</React.Fragment>;
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            {!!runStart && <Text style={[styles.runFlag, runFlagBox(fontSize)]}>{getFlagForLanguage(runStart)}</Text>}
            {drawWord(word, i)}
            {!!runEnd && <Text style={[styles.runFlag, runFlagBox(fontSize)]}>{getFlagForLanguage(runEnd)}</Text>}
          </View>
        );
      })}
    </View>
  );
  return input.wrap ? input.wrap(line, { textWords, occurrenceMap, tokenEnds }) : line;
  function drawWord(word: string, i: number): ReactElement<{ style?: any }> {
    const tail = tails.get(i);
    const drawn = withUnder(withMarks(withBand(renderWord(tail ? word.slice(0, -tail.length) : word, i), i), i), i);
    return hyphenAfter(i) ? withHyphen(drawn, i) : drawn;
  }
  // The color of the word next to the hyphen at `i` with the higher level, the one before it when they tie
  function hyphenShade(i: number): { color: string; ink: Ink } {
    const before = shadeOf(i - 1, 'last');
    const after = shadeOf(i + 1, 'first');
    return after.rank > before.rank ? after : before;
  }
  // A word's level color and how well it's known, as renderWord colors it; of an elided word, e.g. d'herbe,
  // the part on the `side` next to the hyphen
  function shadeOf(i: number, side: 'first' | 'last'): { color: string; ink: Ink; rank: number } {
    const whole = cleanLyricWord(textWords[i]);
    const parts = (hasFrenchLanguage || hasItalianLanguage) && whole && hasContractedPrefix(whole) && !findWordEntry(whole)
      ? splitElisionParts(whole) ?? []
      : [];
    const word = parts.length > 1 ? parts[side === 'first' ? 0 : parts.length - 1] : whole;
    const entry = word ? (parts.length > 1 ? findWordEntry(word) : findSavedEntry(word)) : undefined;
    const language = lineLanguages?.[0] || 'unknown';
    const ignored = !!word && (isIgnoredWord(whole, language) || isIgnoredWord(word, language));
    const listed = !entry && !ignored && !!word && isListed(word);
    const level = entry?.masteryLevel ?? (listed ? 'Known' : undefined);
    const color = ignored
      ? Colors.textMuted
      : highlightNewWords
      ? (entry || listed ? Colors.textMuted : Colors.text)
      : showMasteryLevelColors && level ? getMasteryLevelColor(level) : Colors.text;
    return { color, ink: { word: word.toLowerCase(), token: i }, rank: ignored ? -1 : level ? LEVEL_RANK[level] : 0 };
  }
  function hyphenAfter(i: number): boolean {
    return !!textWords[i]?.trim() && CHAIN_HYPHEN.test(textWords[i + 1] ?? '');
  }
  // A word of a sentence written with hyphens, kept together with its hyphen so a line never starts with one.
  // The pair takes over the word's layout report
  function withHyphen(drawn: ReactElement<{ style?: unknown }>, i: number): ReactElement<{ style?: unknown }> {
    return (
      <View key={i} onLayout={onWordLayout?.(i)} style={{ flexDirection: isRtlSong !== !!I18nManager.isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end' }}>
        {React.cloneElement(drawn as ReactElement<{ onLayout?: unknown }>, { onLayout: undefined })}
        {withUnder(withBand(renderWord(textWords[i + 1], i + 1), i + 1), i + 1)}
      </View>
    );
  }
  // Every token gets a place under it, so the words stay on one baseline. It takes over the word's layout report
  function withUnder(drawn: ReactElement<{ style?: unknown }>, i: number): ReactElement<{ style?: unknown }> {
    if (!input.under) return drawn;
    const word = textWords[i].trim() ? cleanLyricWord(textWords[i]) : '';
    return (
      <View key={i} onLayout={onWordLayout?.(i)} style={{ alignItems: 'center' }}>
        {React.cloneElement(drawn as ReactElement<{ onLayout?: unknown }>, { onLayout: undefined })}
        {input.under(word, word ? (wordLanguagesOf(text, word) ?? lineLanguages)?.[0] : undefined)}
      </View>
    );
  }
  // The band behind a word of the sentence being said: under its text only, so it's one even strip whatever sits above the words
  function withBand(drawn: ReactElement<{ style?: any; children?: ReactNode }>, i: number): ReactElement<{ style?: any }> {
    // The band's place is kept in a line that isn't said, or its words would be built again as the voice comes and goes
    const kept = input.said !== undefined && !!picks && !!textWords[i].trim();
    if (!input.said || !picks) return kept ? React.cloneElement(drawn, undefined, null, drawn.props.children) : drawn;
    if (!textWords[i].trim()) {
      const { marginHorizontal, ...style } = drawn.props.style;
      return React.cloneElement(drawn, { style: { ...style, paddingHorizontal: marginHorizontal, backgroundColor: Tint.selected } });
    }
    return React.cloneElement(drawn, undefined, <SaidBand key="said" picks={picks} line={lineIndex} token={i} height={lineH} />, drawn.props.children);
  }
  // The word with its footnote marks, kept together so a line never starts with a mark. The pair takes over the
  // word's layout report, which a drag across words reads
  function withMarks(drawn: ReactElement<{ style?: unknown }>, i: number): ReactElement<{ style?: unknown }> {
    const marks = marksAfter.get(i);
    if (!marks) return drawn;
    return (
      <View key={i} onLayout={onWordLayout?.(i)} style={{ flexDirection: isRtlSong !== !!I18nManager.isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end' }}>
        {React.cloneElement(drawn as ReactElement<{ onLayout?: unknown }>, { onLayout: undefined })}
        {marks.map((mark, k) => (
          <Pressable key={k} onPress={mark.onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Footnote ${mark.label}`} style={{ height: lineH, paddingHorizontal: 2 }}>
            <Text style={{ fontSize: fontSize * 0.65, lineHeight: fontSize, color: Colors.primaryLight }}>{mark.label}</Text>
          </Pressable>
        ))}
        {tails.has(i) && (
          <Text style={{ ...tailFont(i), fontSize, lineHeight: lineH, color: lastWordColor }}>{tails.get(i)}</Text>
        )}
      </View>
    );
  }
  function renderWord(word: string, i: number): ReactElement<{ style?: unknown }> {
        const font = fontOf(i);
        // A quiz's blanked-out word: the gap in the quiz's color, with room above like the words around it
        if (input.gapToken && word.includes(input.gapToken)) {
          return (
            <View key={i} style={{ alignItems: 'center' }}>
              <View style={[styles.annotationSpace, roomStyle]} />
              <Text accessibilityLabel="Gap to fill in" style={[styles.gap, { ...font, fontSize, lineHeight: lineH }]}>
                {word}
              </Text>
            </View>
          );
        }
        if (!word.trim()) {
          // Wide spacing: more room between words, so a tap lands on the one meant
          return (
            <Text key={i} style={{ ...font, fontSize, lineHeight: lineH, marginHorizontal: wideWordSpacing ? fontSize * 0.3 : 0 }}>
              {word}
            </Text>
          );
        }

        const split = splitParts.get(i);
        const cleanedWord = split?.phrase ?? cleanLyricWord(word);
        // Tapping a part of a selected phrase whose words sit apart selects the word on its own
        const single = split ? { word, occurrence: wordOccurrences[i] || 1 } : undefined;

        // A phrase like "tout à fait" shows whole, as saved or being selected
        const isPhrase = cleanedWord.includes(' ');
        const hasContractedPrefixWord = !isPhrase && hasContractedPrefix(cleanedWord);

        // Check if this word should be split for elision rendering (e.g., l'essence → l' + essence, dell'umanità → dell' + umanità),
        // unless the whole word is saved (e.g., c'est)
        const elisionParts = cleanedWord && hasContractedPrefixWord && (hasFrenchLanguage || hasItalianLanguage) && !findWordEntry(cleanedWord)
          ? splitElisionParts(cleanedWord)
          : null;

        if (elisionParts && elisionParts.length > 1) {
          // Compute display parts by splitting the original text to match the cleaned parts
          // The punctuation around the word stays uncolored, e.g. the comma in l'amour,
          const { leading, trailing } = splitEdgePunctuation(word);
          const cleanStart = leading.length;
          const cleanEnd = word.length - trailing.length;

          const displayParts = elisionDisplayParts(cleanedWord, word.slice(cleanStart, cleanEnd))?.display ?? elisionParts;

          const isElisionIgnored = isIgnoredWord(cleanedWord, lineLanguages?.[0] || 'unknown');
          const partEntries = elisionParts.map(part =>
            part ? findWordEntry(part) ?? null : null
          );

          const mainEntry = [...partEntries].reverse().find(e => e !== null) || null;

          const ctx = mainEntry ? findWordContext(mainEntry, text, occurrenceMap[i] || 1) : null;

          // Known words go without IPA and emoji
          const quiet = quietKnownWords && mainEntry?.masteryLevel === 'Known';
          let displayContent = '';
          if (showIpa && mainEntry && !quiet) {
            // Every saved part adds its own IPA, e.g. n' (/n‿/) and passe (/pas/) read /n‿pas/
            const partIpas = partEntries.map((entry, pi) => {
              if (!entry || (pi < partEntries.length - 1 && quietKnownWords && entry.masteryLevel === 'Known')) return '';
              const value = pi === partEntries.length - 1
                ? formIpa(entry, cleanedWord) || ctx?.ipa || entry.pronunciation
                : formIpa(entry, elisionParts[pi]) || entry.pronunciation;
              return value ? formatIpa(value, false) : '';
            }).filter(Boolean);
            const fallback = formIpa(mainEntry, cleanedWord) || ctx?.ipa || mainEntry.pronunciation;
            if (partIpas.length > 1) displayContent = formatIpa(partIpas.join(''), showIpaBrackets);
            else if (fallback) displayContent = formatIpa(fallback, showIpaBrackets);
          }

          const contextEmoji = ctx?.emoji;
          const globalEmoji = mainEntry?.emoji;
          const effectiveEmoji = contextEmoji || globalEmoji;
          const asked = guessing(cleanedWord) || elisionParts.some((part) => guessing(part));
          const shouldShowEmoji = !asked && showEmoji && mainEntry && !quiet && effectiveEmoji &&
            effectiveEmoji !== getFlagForLanguage(mainEntry.language);

          // Every saved part adds its own meaning, e.g. j' (I) and te (you) read "I you"
          const meaningText = !asked && showMeaning && mainEntry && !quiet
            ? (() => {
                const partMeanings = partEntries.map((entry, pi) => {
                  if (!entry) return '';
                  if (pi < partEntries.length - 1 && quietKnownWords && entry.masteryLevel === 'Known') return '';
                  const partCtx = entry === mainEntry ? ctx : findWordContext(entry, text, occurrenceMap[i] || 1);
                  const partFit = fittingMeaning(entry, partCtx);
                  if (meaningQuiet(entry, quietKnownWords, partFit || partCtx?.definition || entry.contexts.find((c) => c.definition)?.definition)) return '';
                  return meaningAbove(entry, partCtx, partFit);
                });
                return (hasFrenchLanguage ? orderElisionMeanings(elisionParts, partMeanings) : partMeanings).filter(Boolean).join(' ');
              })()
            : '';

          // The start is saved but the rest isn't yet (s' of s'amarrer): its meaning and IPA sit over the start, not centered
          const startOnly = onlyStartSaved(partEntries);

          // The start of the word, e.g. j', is selected on its own; the rest selects the whole word
          const startOccurrences = elisionParts.map((part) => (elidedStartCounts[part.toLowerCase()] = (elidedStartCounts[part.toLowerCase()] || 0) + 1));
          const isWholeSelected = !!selectedWord && cleanedWord.toLowerCase() === selectedWord.toLowerCase();
          const selectedParts = elisionParts.map((part, pi) => !isWholeSelected && !!selectedWord && part.toLowerCase() === selectedWord.toLowerCase() &&
            lineIndex === selectedLineIndex && startOccurrences[pi] === selectedOccurrence);
          const partColors = elisionParts.map((part, pi) => {
            const partEntry = partEntries[pi];
            return isElisionIgnored || isIgnoredWord(part, lineLanguages?.[0] || 'unknown')
              ? Colors.textMuted
              : highlightNewWords
              ? (partEntry || isListed(part) ? Colors.textMuted : Colors.text)
              : (showMasteryLevelColors && partEntry?.masteryLevel)
                ? getMasteryLevelColor(partEntry.masteryLevel)
                : showMasteryLevelColors && !partEntry && isListed(part)
                ? getMasteryLevelColor('Known')
                : Colors.text;
          });
          const partInks = elisionParts.map((part): Ink => ({ word: part.toLowerCase(), token: i }));
          lastWordColor = partColors[partColors.length - 1];
          lastWordInk = partInks[partInks.length - 1];

          return (
            <View key={i} onLayout={onWordLayout?.(i)} style={{ alignItems: 'center' }}>
              <View style={[styles.annotationSpace, roomStyle, startOnly && { alignSelf: 'flex-start' }]}>
                {shouldShowEmoji && (
                  <Text style={styles.wordAnnotation}>
                    {effectiveEmoji}
                  </Text>
                )}
                {(!!meaningText || !!displayContent) && (
                  <View style={[styles.annotationStack, startOnly && { alignItems: 'flex-start' }, { paddingHorizontal: annotationGap }]}>
                    {!!meaningText && (
                      <Text style={styles.wordAnnotation}>
                        {meaningText}
                      </Text>
                    )}
                    {!!displayContent && (
                      <Text style={styles.wordAnnotation}>
                        {displayContent}
                      </Text>
                    )}
                  </View>
                )}
              </View>
              <View style={styles.elisionRow}>
                {elisionParts.map((part, pi) => {
                  const startOccurrence = startOccurrences[pi];
                  const displayPart = displayParts[pi] || part;
                  return (
                    // Picking words picks the part tapped, e.g. Amérique of l'Amérique (LYR-334)
                    <View key={pi}>
                      <Text style={{ ...font, fontSize, lineHeight: lineH, color: Colors.text }}>
                      {inked(partInks[pi], (said) => {
                        const partColor = inkColor(said, partColors[pi]);
                        return (
                          <>
                            {pi === 0 && renderEdge(leading, partColor, fontSize, lineH, font)}
                            <Text
                              {...touch(onWordPress && (() => onWordPress(part, startOccurrence)), startOf(i) + Math.max(0, textWords[i].indexOf(part)))}
                              style={{
                                color: partColor,
                                ...font,
                                fontSize,
                                lineHeight: lineH,
                              }}
                            >
                              {displayPart}
                            </Text>
                            {pi === elisionParts.length - 1 && renderEdge(trailing, partColor, fontSize, lineH, font)}
                          </>
                        );
                      })}
                      </Text>
                      {outline(partInks[pi], selectedParts[pi], { part: pi, parts: elisionParts.length, letters: displayPart, leading: pi === 0 ? leading : '', trailing: pi === elisionParts.length - 1 ? trailing : '', textStyle: { ...font, fontSize, lineHeight: lineH } })}
                    </View>
                  );
                })}
                {isWholeSelected && outline({ word: cleanedWord.toLowerCase(), token: i }, true, { letters: word, leading, trailing, textStyle: { ...font, fontSize, lineHeight: lineH } })}
              </View>
            </View>
          );
        }

        // Standard rendering for non-elision words
        const wordEntry = cleanedWord ? findSavedEntry(cleanedWord) ?? null : null;

        const isSelected = selectedWord && cleanedWord.toLowerCase() === selectedWord.toLowerCase();
        const isActiveOccurrence = isSelected && lineIndex === selectedLineIndex && (occurrenceMap[i] || 1) === selectedOccurrence;

        const wordCtx = wordEntry ? findWordContext(wordEntry, text, occurrenceMap[i] || 1) : null;

        // Known words go without IPA and emoji, unless tapped. A phrase whose words sit apart shows its emoji
        // over its first word only, and each word its own IPA
        const knownQuiet = quietKnownWords && wordEntry?.masteryLevel === 'Known' && !isActiveOccurrence;
        const quiet = knownQuiet || !!split?.part;
        let displayContent = '';
        if (showIpa && split) {
          // Each word of a phrase whose words sit apart shows its own IPA, as any word does
          const ownWord = cleanLyricWord(word);
          const ownEntry = ownWord ? findSavedEntry(ownWord) ?? null : null;
          const ownQuiet = quietKnownWords && ownEntry?.masteryLevel === 'Known' && !isActiveOccurrence;
          if (ownEntry && !ownQuiet) {
            const ownCtx = findWordContext(ownEntry, text, wordOccurrences[i] || 1);
            const ownIpa = formIpa(ownEntry, ownWord) || ownCtx?.ipa || ownEntry.pronunciation;
            if (ownIpa) displayContent = formatIpa(ownIpa, showIpaBrackets);
          }
        } else if (showIpa && wordEntry && !quiet) {
          const ipaValue = formIpa(wordEntry, cleanedWord) || wordCtx?.ipa || wordEntry.pronunciation;
          if (ipaValue) {
            displayContent = formatIpa(ipaValue, showIpaBrackets);
          }
        }

        const contextEmoji = wordCtx?.emoji;
        const globalEmoji = wordEntry?.emoji;
        let effectiveEmoji = contextEmoji || globalEmoji;
        let shouldShowEmoji = showEmoji && wordEntry && !quiet && effectiveEmoji &&
          effectiveEmoji !== getFlagForLanguage(wordEntry.language);

        const isIgnored = !!cleanedWord && isIgnoredWord(cleanedWord, lineLanguages?.[0] || 'unknown');
        // Ignored words show their IPA too, so the lyrics read the same all through
        const ipaKept = isIgnored;
        // A word on the known list reads like a saved Known word: its color, and no IPA when known words go quiet
        const listed = !wordEntry && !isIgnored && !!cleanedWord && !isPhrase && isListed(cleanedWord);

        const compoundParts = !wordEntry && !isIgnored && isGermanSong && cleanedWord && !isPhrase
          ? compoundPartsOf(cleanedWord)
          : null;
        const compoundStart = compoundParts ? word.indexOf(cleanedWord) : -1;
        const compoundEntries = compoundParts?.map((part) => findWordEntry(part.lemma));

        // A split compound shows its parts' IPA joined, e.g. Liebesbrief -> /ˈliːbəsbʁiːf/,
        if (showIpa && compoundParts && compoundEntries) {
          const compoundIpa = joinCompoundIpa(
            compoundParts,
            compoundEntries.map((entry) => entry && firstIpa(findWordContext(entry, text)?.ipa || entry.pronunciation))
          );
          if (compoundIpa) displayContent = formatIpa(compoundIpa, showIpaBrackets);
        }

        // and its parts' emojis side by side, e.g. Liebesbrief -> 💕✉️ (parts without one are skipped)
        if (showEmoji && compoundParts && compoundEntries) {
          const compoundEmoji = compoundEntries
            .map((entry) => {
              const emoji = entry && (findWordContext(entry, text)?.emoji || entry.emoji);
              return emoji && emoji !== getFlagForLanguage(entry.language) ? emoji : '';
            })
            .join('');
          if (compoundEmoji) {
            effectiveEmoji = compoundEmoji;
            shouldShowEmoji = true;
          }
        }

        // A new word shows the IPA preloaded for it, in white like any word not saved, without saving it
        if (showIpa && !displayContent && !wordEntry && (!isIgnored || ipaKept) && !knownListQuiet(listed, quietKnownWords, isActiveOccurrence) && !split && !isPhrase && cleanedWord) {
          const preloaded = getPreloadedIpa((wordLanguagesOf(text, cleanedWord) ?? lineLanguages)?.[0], cleanedWord);
          if (preloaded) displayContent = formatIpa(preloaded, showIpaBrackets);
        }

        const gap = !compoundParts && !split ? gapEntry(cleanedWord) : undefined;
        if (gap) {
          const isGapSelected = isActiveOccurrence;
          return (
            <View key={i} style={{ alignItems: 'center' }}>
              <View style={[styles.annotationSpace, roomStyle]} />
              <Text
                onPress={onGapPress && (() => onGapPress(gap, word, occurrenceMap[i] || 1))}
                accessibilityRole="button"
                accessibilityLabel="Gap to fill in"
                style={[styles.gap, isGapSelected && styles.gapSelected, { ...font, fontSize, lineHeight: lineH }]}
              >
                {GAP}
              </Text>
            </View>
          );
        }

        const edgePunctuation = splitEdgePunctuation(word);
        // A saved Russian or Ukrainian word shows its stress from its IPA, e.g. любо́вь
        const stressIpa = firstIpa((wordEntry && formIpa(wordEntry, cleanedWord)) || wordCtx?.ipa || wordEntry?.pronunciation);
        const stressedWord = isStressSong && showIpa && stressIpa && wordEntry &&
          removeStressMarks(cleanedWord.toLowerCase()) === removeStressMarks(wordEntry.word.toLowerCase())
          ? addStressMark(edgePunctuation.core, stressIpa)
          : edgePunctuation.core;
        const ownInk: Ink = { word: cleanedWord.toLowerCase(), token: i };
        const ownColor = isIgnored
            ? Colors.textMuted
            : highlightNewWords
            // Only the words left to learn stand out
            ? (wordEntry || listed ? Colors.textMuted : Colors.text)
            : (showMasteryLevelColors && wordEntry?.masteryLevel)
            ? getMasteryLevelColor(wordEntry.masteryLevel)
            : showMasteryLevelColors && listed
            ? getMasteryLevelColor('Known')
            : Colors.text;
        // Punctuation on its own after a space (French "fait ?", "fait »") takes the word before it
        const followsWord = !cleanedWord && isSpacedClosingPunctuation(word) && !!lastWordColor;
        // The hyphen between two words of a sentence written with hyphens takes the better-known one's color
        const joining = CHAIN_HYPHEN.test(word) && textWords[i - 1]?.trim() && textWords[i + 1]?.trim() ? hyphenShade(i) : null;
        const baseColor = joining ? joining.color : followsWord && lastWordColor ? lastWordColor : ownColor;
        const ink = joining ? joining.ink : followsWord && lastWordInk ? lastWordInk : ownInk;
        if (cleanedWord && !joining) {
          lastWordColor = ownColor;
          lastWordInk = ownInk;
        }

        // A phrase written apart, e.g. viel zu viel, with no IPA of its own shows each of its words' own IPA
        if (isPhrase && showIpa && !split && !displayContent && !compoundParts) {
          const phraseWordList = edgePunctuation.core.split(/\s+/).filter(Boolean);
          const ownIpas = phraseWordList.map((pw) => {
            const ownWord = cleanLyricWord(pw);
            const ownEntry = ownWord ? findSavedEntry(ownWord) ?? null : null;
            if (!ownEntry || (quietKnownWords && ownEntry.masteryLevel === 'Known' && !isActiveOccurrence)) return '';
            const ownIpa = formIpa(ownEntry, ownWord) || findWordContext(ownEntry, text)?.ipa || ownEntry.pronunciation;
            return ownIpa ? formatIpa(ownIpa, showIpaBrackets) : '';
          });
          if (ownIpas.some(Boolean)) {
            const phraseStyle = (wordColor: string) => [
              {
                color: wordColor,
                ...font,
                fontSize,
                lineHeight: lineH,
              },
              !!wordEntry && {
                textDecorationLine: 'underline' as const,
                textDecorationStyle: 'solid' as const,
                textDecorationColor: wordColor,
              },
            ];
            return (
              <View key={i} onLayout={onWordLayout?.(i)} style={{ flexDirection: 'row' }}>
                {phraseWordList.map((pw, pi) => (
                  <View key={pi} style={{ alignItems: 'center' }}>
                    <View style={[styles.annotationSpace, roomStyle]}>
                      {!!ownIpas[pi] && <Text style={styles.wordAnnotation}>{ownIpas[pi]}</Text>}
                    </View>
                    <Text
                      {...touch(onWordPress && (() => onWordPress(word, occurrenceMap[i] || 1, single)), startOf(i) + word.indexOf(pw))}
                      style={{ ...font, fontSize, lineHeight: lineH, color: Colors.text }}
                    >
                      {inked(ink, (said) => {
                        const wordColor = inkColor(said, baseColor);
                        return (
                          <>
                            {pi === 0 && renderEdge(edgePunctuation.leading, wordColor, fontSize, lineH, font)}
                            <Text style={phraseStyle(wordColor)}>{pw}</Text>
                            {pi < phraseWordList.length - 1 && <Text style={phraseStyle(wordColor)}>{' '}</Text>}
                            {pi === phraseWordList.length - 1 && renderEdge(edgePunctuation.trailing, wordColor, fontSize, lineH, font)}
                          </>
                        );
                      })}
                    </Text>
                  </View>
                ))}
                {outline(ink, !!isSelected, { ...edgePunctuation, letters: word, textStyle: { ...font, fontSize, lineHeight: lineH } })}
              </View>
            );
          }
        }

        // Japanese characters keep no empty space above them, so a line with nothing to show
        // above it stays as tight as the lyrics themselves
        const isLoadingWord = !displayContent && !!cleanedWord && (
          !!isWordLoading?.(cleanedWord, occurrenceMap[i] || 1) ||
          (showIpa && !wordEntry && (!isIgnored || ipaKept) && !split && !isPhrase &&
            !!isPreloadPending?.((wordLanguagesOf(text, cleanedWord) ?? lineLanguages)?.[0], cleanedWord)));
        // A phrase whose words sit apart shares its meaning among them: "feel like" reads feel over komm, like over vor
        const wordFit = wordEntry ? fittingMeaning(wordEntry, wordCtx) : null;
        const savedMeaning = showMeaning && wordEntry && !knownQuiet
          && !meaningQuiet(wordEntry, quietKnownWords && !isActiveOccurrence, wordFit || wordCtx?.definition || wordEntry.contexts.find((c) => c.definition)?.definition)
          ? meaningAbove(wordEntry, wordCtx, wordFit) : '';
        // A word not saved yet shows the meaning read with its IPA that its line's translation has, e.g. ancora -> still; known-list words too, unless known words go quiet
        const fullMeaning = savedMeaning || (
          showMeaning && !wordEntry && !isIgnored && !knownListQuiet(listed, quietKnownWords, isActiveOccurrence) && !split && !isPhrase && !compoundParts && cleanedWord
            ? unsavedMeaningAbove(getPreloadedWord((wordLanguagesOf(text, cleanedWord) ?? lineLanguages)?.[0], cleanedWord)?.definitions, lineTranslation, (wordLanguagesOf(text, cleanedWord) ?? lineLanguages)?.[0])
            : ''
        );
        const meaningText = guessing(cleanedWord)
          ? ''
          : split
          ? splitPhraseMeaning(fullMeaning, split.part, splitPartCounts.get(split.phrase) ?? 1)
          : quiet ? '' : fullMeaning;
        if (guessing(cleanedWord)) shouldShowEmoji = false;
        const hasAnnotation = !!shouldShowEmoji || !!displayContent || !!meaningText || isLoadingWord;
        const keepAnnotationSpace = hasAnnotation || !isCjkWord(word);

        return (
          <View key={i} onLayout={onWordLayout?.(i)} style={{ alignItems: 'center' }}>
            {keepAnnotationSpace && (
              <View style={[styles.annotationSpace, roomStyle]}>
                {shouldShowEmoji && (
                  <Text style={styles.wordAnnotation}>
                    {effectiveEmoji}
                  </Text>
                )}
                {(!!meaningText || !!displayContent) && (
                  <View style={[styles.annotationStack, { paddingHorizontal: annotationGap }]}>
                    {!!meaningText && (
                      <Text style={styles.wordAnnotation}>
                        {meaningText}
                      </Text>
                    )}
                    {!!displayContent && (
                      <Text style={styles.wordAnnotation}>
                        {displayContent}
                      </Text>
                    )}
                  </View>
                )}
                {isLoadingWord && (
                  <ActivityIndicator size={10} color={Colors.textSecondary} accessibilityLabel="Loading IPA" />
                )}
              </View>
            )}
            <View>
            <Text
              {...touch(onWordPress && (() => onWordPress(split ? split.phrase : word, occurrenceMap[i] || 1, single)), startOf(i))}
              style={{
                ...font,
                fontSize,
                lineHeight: lineH,
                color: Colors.text,
              }}
            >
              {inked(ink, (said) => compoundParts && compoundStart >= 0 ? (
                <>
                  {word.slice(0, compoundStart)}
                  {compoundParts.map((part, pi) => {
                    const partEntry = compoundEntries?.[pi];
                    const partColor = said
                      ? Colors.white
                      : highlightNewWords
                      ? (partEntry ? Colors.textMuted : Colors.text)
                      : (showMasteryLevelColors && partEntry?.masteryLevel)
                        ? getMasteryLevelColor(partEntry.masteryLevel)
                        : Colors.text;
                    return (
                      <React.Fragment key={pi}>
                        <Text
                          style={{
                            color: partColor,
                            ...font,
                            fontSize,
                            lineHeight: lineH,
                          }}
                        >
                          {part.text}{part.after}
                        </Text>
                      </React.Fragment>
                    );
                  })}
                  {word.slice(compoundStart + cleanedWord.length)}
                </>
              ) : (
                // The punctuation around the word takes its color, e.g. the brackets in (Amore) and the question mark in mich?
                <>
                  {renderEdge(edgePunctuation.leading, inkColor(said, baseColor), fontSize, lineH, font)}
                  <Text
                    style={[
                      {
                        color: inkColor(said, baseColor),
                        ...font,
                        fontSize,
                        lineHeight: lineH,
                      },
                      // A saved phrase, from this song or another, reads as one: tout à fait
                      isPhrase && !!wordEntry && {
                        textDecorationLine: 'underline',
                        textDecorationStyle: 'solid',
                        textDecorationColor: inkColor(said, baseColor),
                      },
                    ]}
                  >
                    {/* A phrase joined into one word still tells which of its words is held */}
                    {onWordHold && /\s/.test(edgePunctuation.core)
                      // Plain spans, which keep the phrase's size and font: the app's Text would give each piece its own (14)
                      ? stressedWord.split(/(\s+)/).map((piece, pi, pieces) => (
                          <SpanText
                            key={pi}
                            {...touch(onWordPress && (() => onWordPress(split ? split.phrase : word, occurrenceMap[i] || 1, single)), startOf(i) + edgePunctuation.leading.length + pieces.slice(0, pi).join('').length)}
                          >
                            {piece}
                          </SpanText>
                        ))
                      : stressedWord}
                  </Text>
                  {renderEdge(edgePunctuation.trailing, inkColor(said, baseColor), fontSize, lineH, font)}
                </>
              ))}
            </Text>
            {!!cleanedWord && outline(ownInk, !!isSelected, { letters: edgePunctuation.core, leading: edgePunctuation.leading, trailing: edgePunctuation.trailing, textStyle: { ...font, fontSize, lineHeight: lineH } })}
            </View>
          </View>
        );
  }
}

/** A word's own color, or white on the band of the word being said */
const inkColor = (said: boolean | undefined, own: string): string => (said ? Colors.white : own);

// A selected word keeps its color and gets a frame (WordOutline), never bold: bold is wider and re-wraps the paragraph

// A gap in the lyrics, the same length whatever the missing word, so it doesn't give it away
const GAP = '_____';
/** The hyphen between two words of a sentence written with hyphens, a token of its own (splitHyphenSentence) */
const CHAIN_HYPHEN = /^[-‐‑]$/;
const LEVEL_RANK = { Seen: 1, Recognized: 2, Recalled: 3, Known: 4 } as const;

// A token of only closing punctuation, e.g. ? ! : ; » ” ) …
export const isSpacedClosingPunctuation = (token: string) => /^[?!:;»”’)\]}….,]+$/.test(token);

// Punctuation next to a word (brackets, quotes, commas, ?) is colored like the word
function renderEdge(text: string, color: string, fontSize: number, lineHeight = fontSize * 1.6, font?: TextStyle): React.ReactNode {
  if (!text) return text;
  return <Text style={{ ...font, color, fontSize, lineHeight }}>{text}</Text>;
}

const styles = StyleSheet.create({
  // The flag is smaller than the words in a box of the same height, so its baseline sits about 1.5px high: moved down to the words' baseline
  elisionRow: { flexDirection: 'row' },
  lineFlag: { marginRight: 6, alignSelf: 'flex-end', includeFontPadding: false, transform: [{ translateY: 1.5 }] },
  runFlag: { alignSelf: 'flex-end', marginHorizontal: 1, includeFontPadding: false },
  gap: { color: Colors.primary },
  gapSelected: { backgroundColor: 'rgba(108, 92, 231, 0.18)' },
  annotationSpace: {
    minHeight: 14,
    marginBottom: -6,
    flexDirection: 'row',
    gap: 4,
  },
  annotationNone: { minHeight: 0, marginBottom: 0 },
  annotationStack: {
    alignItems: 'center',
  },
  wordAnnotation: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
});
