import { Ionicons } from '@expo/vector-icons';
import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, Platform, StyleSheet, TouchableOpacity, View, type ScrollView } from 'react-native';
import { getFlagForLanguage, isRomanized } from '../constants/languages';
import { Colors } from '../constants/theme';
import { Text } from './Text';
import LineHoverActions from './LineHoverActions';
import { GlassScroll } from './GlassHeader';
import type { GlassHeader } from '../hooks/useGlassHeader';
import { useLineOverMenu, type LineMenu } from '../hooks/useLineOverMenu';
import { lineBlockHover } from '../utils/lineBlockHover';
import type { WordContext } from '../types';
import { findDefinitionHighlights, findPickedHighlight } from '../utils/definitionHighlight';
import { detectSongSections, type SectionKind, type SongSection } from '../utils/songSections';
import { getLineNote } from '../utils/lineNotes';
import { getScrollPosition, setScrollPosition } from '../services/scrollPositions';
import { HAND_SCROLL_HOLD_MS, glideY, isHandScroll, timeScrollY } from '../utils/timeScroll';

export interface LearnLine {
  original: string;
  translations: {
    language: string;
    /** Selects the translation: its language, or "English 2" for a second one in a language */
    key: string;
    /** Set when the language has several translations, to tell them apart */
    label?: string;
    icon?: string | null;
    text: string;
    show: boolean;
    /** In the language the song's is learned from (Settings), so it's shown first */
    first?: boolean;
  }[];
  /** Made offline for a song in Cyrillic, Greek, Korean, Hindi or Arabic without a Romanized version */
  romanized?: string;
}

interface LearnLyricsViewProps {
  /** Drawn after the lyrics, scrolling with them */
  footer?: ReactNode;
  lines: LearnLine[];
  fontSize: number;
  showTranslations: boolean;
  selectedLanguages: string[];
  blurTranslations: boolean;
  /** The Line flags setting (on by default): translations of a multilingual song, or several at once, start with their language's flag */
  showLineFlags?: boolean;
  multilingualSong?: boolean;
  unblurredTranslations: Set<string>;
  renderPressableText: (text: string, lineIndex: number) => ReactNode;
  /**
   * Changes for a line when renderPressableText draws it differently: without it, a new renderPressableText
   * redraws every line, with it only the lines whose number changed
   */
  lineVersions?: number[];
  onTranslationPress: (lineIndex: number, translationIndex: number) => void;
  /** A translation held, for the line's menu, as holding the line itself */
  onHoldLine?: (lineIndex: number) => void;
  /** The line menu open over the lyrics, which show only its line: keeps the line clear of it */
  lineMenu?: LineMenu | null;
  /** Web: the buttons shown while the mouse is over a line, one for each action of the long-press sheet */
  onCopyLine?: (lineIndex: number) => void;
  /** Opens Say the line for it (LYR-211) */
  onSayLine?: (lineIndex: number) => void;
  onEditLine?: (lineIndex: number) => void;
  onToggleIgnoreLine?: (lineIndex: number) => void;
  /** Whether a line is left out of learning, for its Ignore button */
  isLineIgnored?: (original: string) => boolean;
  onChangeLineLanguage?: (lineIndex: number) => void;
  onEditLineTranslation?: (lineIndex: number) => void;
  /** Web: the play button next to it; only given for a song with synced lyrics */
  onPlayLine?: (lineIndex: number) => void;
  highlightLineIndex?: number | null;
  // One list of definitions per word to highlight, best first
  highlightDefinitions?: string[][];
  // Which occurrence of the word in its line is selected (1-based), to highlight the same one in the translation
  highlightOccurrence?: number;
  // Where the selected word's meaning was picked in the translation, so a meaning that's there twice
  // ("to ... to") highlights the one picked
  highlightPick?: Pick<WordContext, 'definition' | 'definitionAt' | 'highlight'>;
  // Box and label the song's sections, like the verses and chorus
  showSections?: boolean;
  /** Translations show and each original line is blurred until tapped, to recall it from the meaning */
  reverse?: boolean;
  revealedOriginals?: Set<number>;
  onRevealOriginal?: (lineIndex: number) => void;
  /**
   * Scrolls the line into view each time key changes. With center, the line is kept in the middle whenever the
   * lyrics area resizes after, e.g. as a tapped word's card opens above it or its quiz shows up, until scrolled by hand
   */
  scrollToLine?: { index: number; key: number; center?: boolean } | null;
  /** A line hidden for dictation, to write it from listening */
  dictationLineIndex?: number | null;
  /** Shows only these lines, e.g. the ones with words answered wrong lately */
  onlyLines?: Set<number> | null;
  /** A line to point out, e.g. one found by searching the lyrics */
  foundLineIndex?: number | null;
  /** The line Spotify is playing */
  playingLineIndex?: number | null;
  /** How far through the song the player is, to scroll by for lyrics with no synced timings (LYR-662) */
  timeScroll?: (at: number) => number | null;
  /** Notes on lines, by line text (Song.lineNotes) */
  lineNotes?: Record<string, string>;
  /** Remembers the scroll position under this key, e.g. the song's id, and goes back to it */
  scrollKey?: string;
  /** How much of the bottom a sheet covers, e.g. the word sheet: the lyrics scroll clear of it and center above it */
  bottomInset?: number;
  /** The Liquid Glass header the lyrics run behind (LYR-566) */
  glass?: GlassHeader | null;
  /** The lines on screen and a little around them, once the lyrics stop scrolling, e.g. to preload their words; shownFrom to shownTo are the ones on screen */
  onVisibleRange?: (range: VisibleLines) => void;
  /** How many times each line's preloaded IPA changed, so only the lines that got some are drawn again */
  preloadedLines?: Record<number, number>;
}

export interface VisibleLines {
  from: number;
  to: number;
  shownFrom: number;
  shownTo: number;
}

/** Whether a line is on screen, not only near it */
export const isShownLine = (range: VisibleLines, line: number): boolean => line >= range.shownFrom && line <= range.shownTo;

function TranslationLine({
  text,
  icon,
  flag,
  fontSize,
  isBlurred,
  onPress,
  onHold,
  highlightDefinitions,
  highlightOccurrence,
  highlightPick,
  pickStart = 0,
}: {
  text: string;
  /** Shown at the start of the line with several translations: the site's icon, else the language's flag */
  icon?: string | null;
  flag?: string;
  fontSize: number;
  isBlurred: boolean;
  onPress: () => void;
  onHold?: () => void;
  highlightDefinitions?: string[][];
  highlightOccurrence?: number;
  highlightPick?: Pick<WordContext, 'definition' | 'definitionAt' | 'highlight'>;
  /** Where this translation starts among the line's translations joined by newlines */
  pickStart?: number;
}) {
  if (!text) return null;

  const highlights = !isBlurred && highlightDefinitions?.length
    ? findPickedHighlight(text, highlightPick, pickStart) ?? findDefinitionHighlights(text, highlightDefinitions, highlightOccurrence)
    : null;

  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onHold}
      activeOpacity={isBlurred ? 0.7 : 1}
      style={[styles.translationContainer, styles.translationRow, !!flag && !icon && styles.translationRowBaseline, isBlurred && styles.blurredContainer]}
    >
      {!isBlurred && (icon ? (
        <Image source={{ uri: icon }} style={styles.translationIcon} />
      ) : flag ? (
        <Text style={[styles.translationFlag, { fontSize: fontSize - 4 }]}>{flag}</Text>
      ) : null)}
      <Text
        style={[
          styles.translationLine,
          {
            fontSize: fontSize - 2,
          },
          isBlurred && styles.blurredText,
        ]}
      >
        {highlights ? (
          <>
            {highlights.map(([start, end], i) => (
              <React.Fragment key={i}>
                {text.slice(i === 0 ? 0 : highlights[i - 1][1], start)}
                <Text style={[styles.highlightedText, { fontSize: fontSize - 2 }]}>
                  {text.slice(start, end)}
                </Text>
              </React.Fragment>
            ))}
            {text.slice(highlights[highlights.length - 1][1])}
          </>
        ) : text}
      </Text>
    </TouchableOpacity>
  );
}

export function LearnLyricsLine({
  line,
  lineIndex,
  fontSize,
  showTranslations,
  selectedLanguages,
  blurTranslations,
  showLineFlags,
  multilingualSong,
  unblurredTranslations,
  renderPressableText,
  onTranslationPress,
  highlightLineIndex,
  highlightDefinitions,
  highlightOccurrence,
  highlightPick,
  reverse = false,
  revealedOriginals,
  onRevealOriginal,
  onHoldLine,
  onCopyLine,
  onSayLine,
  onEditLine,
  onToggleIgnoreLine,
  lineIgnored,
  onChangeLineLanguage,
  onEditLineTranslation,
  onPlayLine,
  dictationLineIndex,
  lineNotes,
}: LearnLyricsViewProps & {
  line: LearnLine;
  lineIndex: number;
  /** This line is left out of learning (from isLineIgnored), for its hover Ignore button */
  lineIgnored?: boolean;
}) {
  // Web: the mouse is anywhere over the line block, not just over the original line
  const [hovered, setHovered] = useState(false);
  const hoverable = Platform.OS === 'web' && !!(onSayLine || onCopyLine || onEditLine || onToggleIgnoreLine || onChangeLineLanguage || onEditLineTranslation || onPlayLine);
  const shown = showTranslations
    ? line.translations.filter((translation) => translation.show && selectedLanguages.includes(translation.key))
        .sort((a, b) => Number(!!b.first) - Number(!!a.first))
    : [];
  // The romanized line reads the original out, so it sits right under it and is never blurred
  const romanizedText = shown.find((translation) => isRomanized(translation.language))?.text ||
    (showTranslations ? line.romanized : undefined);
  // A "romanization" that only repeats the original (a Latin-script song) says nothing, so it isn't shown
  // (compared without case, accents or punctuation, so "kündige" vs "kundige" counts as the same)
  const plain = (text: string) =>
    text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const romanized = romanizedText && plain(romanizedText) !== plain(line.original) ? romanizedText : undefined;
  // Reversed, a line with a translation to go from is hidden until tapped, its romanization with it
  const hidden = (reverse && !!line.original.trim() && !revealedOriginals?.has(lineIndex) &&
    shown.some((translation) => !isRomanized(translation.language) && translation.text.trim())) ||
    lineIndex === dictationLineIndex;
  const note = getLineNote(lineNotes, line.original);
  // Where each translation starts in the line's translations joined by newlines, as a picked meaning counts it
  const pickStarts: number[] = [];
  let joined = 0;
  line.translations.forEach((translation, i) => {
    if (isRomanized(translation.language) || !translation.text.trim()) return;
    pickStarts[i] = joined;
    joined += translation.text.length + 1;
  });
  // With several translations on, each starts with its site's icon or its language's flag
  const several = shown.filter((translation) => !isRomanized(translation.language) && translation.text.trim()).length > 1;
  const hold = onHoldLine && line.original.trim() ? () => onHoldLine(lineIndex) : undefined;
  return (
    <View
      style={styles.lineBlock}
      {...(hoverable ? lineBlockHover(setHovered) : {})}
    >
      {hidden ? (
        <TouchableOpacity
          onPress={() => onRevealOriginal?.(lineIndex)}
          activeOpacity={0.7}
          style={[styles.translationContainer, styles.blurredContainer]}
          accessibilityRole="button"
          accessibilityLabel="Show the original line"
        >
          {/* Plain text, since mastery colors, IPA and emoji would hint at the words */}
          <Text style={[styles.hiddenLine, { fontSize }, styles.blurredText]}>{line.original}</Text>
        </TouchableOpacity>
      ) : (
        // Over the translation under it: a selected word's frame reaches below its line (LYR-463)
        <View style={styles.originalLine}>
          <LineHoverActions
            rowHeight={fontSize * 1.6}
            hovered={hovered}
            onSay={onSayLine && line.original.trim() && !lineIgnored ? () => onSayLine(lineIndex) : undefined}
            onCopy={onCopyLine && line.original.trim() ? () => onCopyLine(lineIndex) : undefined}
            onEdit={onEditLine ? () => onEditLine(lineIndex) : undefined}
            onToggleIgnored={onToggleIgnoreLine && line.original.trim() ? () => onToggleIgnoreLine(lineIndex) : undefined}
            ignored={!!lineIgnored}
            onChangeLanguage={onChangeLineLanguage && line.original.trim() ? () => onChangeLineLanguage(lineIndex) : undefined}
            onEditTranslation={onEditLineTranslation && shown.some((t) => !isRomanized(t.language) && t.text.trim()) ? () => onEditLineTranslation(lineIndex) : undefined}
            onPlay={onPlayLine && line.original.trim() ? () => onPlayLine(lineIndex) : undefined}
          >
            {renderPressableText(line.original, lineIndex)}
          </LineHoverActions>
        </View>
      )}
      {!!romanized && !hidden && (
        <TouchableOpacity activeOpacity={1} onLongPress={hold} style={styles.romanizedHold}>
          <Text style={[styles.romanizedLine, { fontSize: fontSize - 2 }]}>{romanized}</Text>
        </TouchableOpacity>
      )}
      {shown
        .filter((translation) => !isRomanized(translation.language))
        .map((translation, translationIndex) => {
          const translationKey = `${lineIndex}-${translationIndex}`;
          return (
            <TranslationLine
              key={translationIndex}
              text={translation.text}
              icon={several && showLineFlags !== false ? translation.icon : undefined}
              flag={showLineFlags !== false && (several || multilingualSong) ? getFlagForLanguage(translation.language) : undefined}
              fontSize={fontSize}
              isBlurred={!reverse && blurTranslations && !unblurredTranslations.has(translationKey)}
              onPress={() => onTranslationPress(lineIndex, translationIndex)}
              onHold={hold}
              highlightDefinitions={lineIndex === highlightLineIndex ? highlightDefinitions : undefined}
              highlightOccurrence={lineIndex === highlightLineIndex ? highlightOccurrence : undefined}
              highlightPick={lineIndex === highlightLineIndex ? highlightPick : undefined}
              pickStart={pickStarts[line.translations.indexOf(translation)] ?? 0}
            />
          );
        })}
      {!!note && !hidden && (
        <View style={styles.noteRow}>
          <Ionicons name="chatbox-ellipses-outline" size={12} color={Colors.primaryLight} style={styles.noteIcon} />
          <Text style={[styles.noteText, { fontSize: Math.max(12, fontSize - 4) }]}>{note}</Text>
        </View>
      )}
    </View>
  );
}

type LineProps = LearnLyricsViewProps & { line: LearnLine; lineIndex: number; lineIgnored?: boolean };

/**
 * Whether a line would look the same: only what concerns this line is compared, e.g. whether it's the
 * highlighted one, so answering a quiz or tapping a word redraws the lines it changes, not all of them
 */
export function sameLine(prev: LineProps, next: LineProps): boolean {
  const i = next.lineIndex;
  for (const key of Object.keys(next) as (keyof LineProps)[]) {
    if (prev[key] === next[key]) continue;
    switch (key) {
      case 'highlightLineIndex':
        if ((prev.highlightLineIndex === i) !== (next.highlightLineIndex === i)) return false;
        break;
      case 'highlightOccurrence':
        if (next.highlightLineIndex === i && prev.highlightOccurrence !== next.highlightOccurrence) return false;
        break;
      case 'highlightPick':
        if (next.highlightLineIndex === i && JSON.stringify(prev.highlightPick) !== JSON.stringify(next.highlightPick)) return false;
        break;
      case 'highlightDefinitions':
        if (next.highlightLineIndex === i && JSON.stringify(prev.highlightDefinitions) !== JSON.stringify(next.highlightDefinitions)) return false;
        break;
      case 'renderPressableText':
        if (!next.lineVersions || prev.lineVersions?.[i] !== next.lineVersions[i]) return false;
        break;
      case 'lineVersions':
        if (prev.lineVersions?.[i] !== next.lineVersions?.[i]) return false;
        break;
      case 'dictationLineIndex':
        if ((prev.dictationLineIndex === i) !== (next.dictationLineIndex === i)) return false;
        break;
      case 'revealedOriginals':
        if (!!prev.revealedOriginals?.has(i) !== !!next.revealedOriginals?.has(i)) return false;
        break;
      // A translation unblurred in another line, or the same languages in a new list, as when a song is opened (LYR-515)
      case 'unblurredTranslations':
        if (next.line.translations.some((_, t) => prev.unblurredTranslations.has(`${i}-${t}`) !== next.unblurredTranslations.has(`${i}-${t}`))) return false;
        break;
      case 'selectedLanguages':
        if (prev.selectedLanguages.join('\n') !== next.selectedLanguages.join('\n')) return false;
        break;
      // What the view draws around the line, not the line
      case 'lines':
      case 'scrollToLine':
      case 'onHoldLine':
      case 'onCopyLine':
      case 'onSayLine':
      case 'onEditLine':
      case 'onToggleIgnoreLine':
      case 'onChangeLineLanguage':
      case 'onEditLineTranslation':
      case 'onPlayLine':
        if (!!prev[key] !== !!next[key]) return false;
        break;
      case 'playingLineIndex':
      case 'foundLineIndex':
      case 'onlyLines':
      case 'scrollKey':
      case 'showSections':
      case 'bottomInset':
      case 'lineMenu':
      case 'onVisibleRange':
      case 'timeScroll':
        break;
      case 'preloadedLines':
        if (prev.preloadedLines?.[i] !== next.preloadedLines?.[i]) return false;
        break;
      default:
        return false;
    }
  }
  return true;
}

const MemoLyricsLine = memo(LearnLyricsLine, sameLine);

const SECTION_COLORS: Record<SectionKind, string> = {
  intro: Colors.blue,
  verse: Colors.textMuted,
  'pre-chorus': Colors.secondary,
  chorus: Colors.primaryLight,
  bridge: Colors.warning,
  hook: '#FD79A8',
  outro: Colors.blue,
};

function SectionBox({ section, children }: { section: SongSection; children: ReactNode }) {
  const color = SECTION_COLORS[section.kind];
  return (
    <View style={[styles.sectionBox, { borderColor: `${color}80` }]}>
      <View style={[styles.sectionLabel, { borderColor: `${color}80` }]}>
        <Text style={[styles.sectionLabelText, { color, fontSize: 11 }]}>{section.label}</Text>
      </View>
      {children}
    </View>
  );
}

export default function LearnLyricsView(props: LearnLyricsViewProps) {
  const { lines, showSections, scrollToLine, scrollKey, bottomInset = 0 } = props;
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const lineRefs = useRef(new Map<number, View>());

  /** What a glass header covers of the lyrics area's top (LYR-566) */
  const covered = () => latest.current.glass?.room() ?? 0;

  // The line to keep in the middle, and how tall the lyrics area is
  const centeringRef = useRef<number | null>(null);
  const viewportHeightRef = useRef(0);
  const bottomInsetRef = useRef(bottomInset);
  bottomInsetRef.current = bottomInset;
  const centerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Centers once the lyrics area stops resizing, e.g. after the word card has slid open
  const centerSoon = () => {
    if (centerTimerRef.current) clearTimeout(centerTimerRef.current);
    centerTimerRef.current = setTimeout(() => {
      const target = centeringRef.current;
      if (target === null) return;
      const line = lineRefs.current.get(target);
      if (!line || !contentRef.current) return;
      line.measureLayout(contentRef.current, (_x, y, _w, h) =>
        scrollRef.current?.scrollTo({ y: Math.max(0, y + h / 2 - (viewportHeightRef.current - bottomInsetRef.current - covered()) / 2), animated: true })
      );
    }, 80);
  };
  useEffect(() => () => {
    if (centerTimerRef.current) clearTimeout(centerTimerRef.current);
  }, []);
  // A sheet covering more or less of the lyrics brings the line back to the middle of what's left
  useEffect(() => {
    if (centeringRef.current !== null) centerSoon();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bottomInset]);

  // Leaving 1 by 1 shows every line again: keep the lyrics hidden until the line is back in place, so they don't scroll from the top
  const [hidden, setHidden] = useState(false);
  const hiddenRef = useRef(false);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reveal = () => {
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    hiddenRef.current = false;
    setHidden(false);
  };
  const prevOnlyLines = useRef(props.onlyLines);
  useLayoutEffect(() => {
    const prev = prevOnlyLines.current;
    prevOnlyLines.current = props.onlyLines;
    if (prev?.size === 1 && !props.onlyLines) {
      hiddenRef.current = true;
      setHidden(true);
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      revealTimerRef.current = setTimeout(reveal, 500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.onlyLines]);
  useEffect(() => () => {
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
  }, []);

  useEffect(() => {
    if (!scrollToLine) return;
    // A jump to a line isn't overruled by the song's time
    holdTimeScroll();
    if (scrollToLine.center) {
      centeringRef.current = scrollToLine.index;
      centerSoon();
      return;
    }
    centeringRef.current = null;
    // After the lines have laid out
    const timer = setTimeout(() => {
      const line = lineRefs.current.get(scrollToLine.index);
      if (!line || !contentRef.current) {
        if (hiddenRef.current) reveal();
        return;
      }
      const instant = hiddenRef.current;
      line.measureLayout(contentRef.current, (_x, y) => {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 80), animated: !instant });
        if (instant) requestAnimationFrame(reveal);
      });
    }, 100);
    return () => clearTimeout(timer);
  }, [scrollToLine]);

  const originals = lines.map((line) => line.original).join('\n');
  const sections = useMemo(
    () => (showSections ? detectSongSections(originals.split('\n')) : []),
    [originals, showSections]
  );

  // Tells which lines are on screen or just off it once scrolling settles, measured from where each line sits
  const scrollYRef = useRef(0);
  const visibleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleRangeRef = useRef('');
  const reportVisibleSoon = () => {
    if (!latest.current.onVisibleRange) return;
    // Scrolling along with the song never stops, so there the report isn't put off by each scroll
    if (visibleTimerRef.current) {
      if (latest.current.timeScroll) return;
      clearTimeout(visibleTimerRef.current);
    }
    visibleTimerRef.current = setTimeout(() => {
      visibleTimerRef.current = null;
      const content = contentRef.current;
      const viewport = viewportHeightRef.current - covered();
      if (!content || !viewport) return;
      const top = scrollYRef.current - viewport / 2;
      const bottom = scrollYRef.current + viewport * 1.5;
      const shownTop = scrollYRef.current;
      const shownBottom = shownTop + viewport;
      const entries = [...lineRefs.current.entries()];
      let pending = entries.length;
      let from = Infinity;
      let to = -1;
      let shownFrom = Infinity;
      let shownTo = -1;
      for (const [index, view] of entries) {
        view.measureLayout(content, (_x, y, _w, h) => {
          if (y + h >= top && y <= bottom) {
            from = Math.min(from, index);
            to = Math.max(to, index);
          }
          if (y + h > shownTop && y < shownBottom) {
            shownFrom = Math.min(shownFrom, index);
            shownTo = Math.max(shownTo, index);
          }
          if (--pending === 0 && to >= 0) {
            const key = `${from}-${to}-${shownFrom}-${shownTo}`;
            if (key === visibleRangeRef.current) return;
            visibleRangeRef.current = key;
            latest.current.onVisibleRange?.({ from, to, shownFrom, shownTo });
          }
        }, () => {
          --pending;
        });
      }
      // Less often along with the song: measuring every line holds up the frames that move it
    }, latest.current.timeScroll ? 1500 : 300);
  };
  useEffect(() => () => {
    if (visibleTimerRef.current) clearTimeout(visibleTimerRef.current);
  }, []);

  const overMenu = useLineOverMenu(props.lineMenu, { scroll: scrollRef, content: contentRef, lines: lineRefs, scrollY: scrollYRef, glass: props.glass, reveal });
  // The menu's line isn't brought back to the middle, which the menu covers
  useEffect(() => {
    if (props.lineMenu) centeringRef.current = null;
  }, [!!props.lineMenu]);

  // No synced timings: the lyrics move down with the song, and are left alone after a scroll by hand (LYR-662)
  const contentHeightRef = useRef(0);
  const handScrollRef = useRef(0);
  const ownScrollsRef = useRef<number[]>([]);
  const holdTimeScroll = () => {
    handScrollRef.current = Date.now();
    ownScrollsRef.current = [];
  };
  const timeScrolling = !!props.timeScroll;
  useEffect(() => {
    if (!timeScrolling) return;
    ownScrollsRef.current = [];
    // Every frame, by small amounts
    let y: number | null = null;
    let last = 0;
    let frame = requestAnimationFrame(function move(time: number) {
      frame = requestAnimationFrame(move);
      const frameMs = last ? Math.min(100, time - last) : 0;
      last = time;
      const now = Date.now();
      const fraction = latest.current.timeScroll?.(now);
      if (now - handScrollRef.current < HAND_SCROLL_HOLD_MS || latest.current.lineMenu || fraction == null || !viewportHeightRef.current) {
        // Picked up again from wherever the lyrics are by then
        y = null;
        return;
      }
      const at = (f: number) => timeScrollY(f, contentHeightRef.current, viewportHeightRef.current);
      const speed = (at(latest.current.timeScroll?.(now + 1000) ?? fraction) - at(fraction)) / 1000;
      const from = y ?? scrollYRef.current;
      y = glideY(from, at(fraction), speed, frameMs);
      const own = ownScrollsRef.current;
      if (own.length && Math.abs(own[own.length - 1] - y) < 0.3) return;
      ownScrollsRef.current = [...own.slice(-9), y];
      scrollRef.current?.scrollTo({ y, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [timeScrolling]);

  // Goes back to where the song was left, once its lines have laid out
  const restoredRef = useRef<string | null>(null);
  const restoreScroll = () => {
    if (!scrollKey || restoredRef.current === scrollKey) return;
    restoredRef.current = scrollKey;
    void getScrollPosition(scrollKey).then((y) => {
      if (y > 0) scrollRef.current?.scrollTo({ y, animated: false });
    });
  };

  // The latest handlers behind stable ones, so a line isn't redrawn just because they're made anew
  const latest = useRef(props);
  latest.current = props;
  const onTranslationPress = useCallback((lineIndex: number, translationIndex: number) => latest.current.onTranslationPress(lineIndex, translationIndex), []);
  const onHoldLine = useCallback((lineIndex: number) => latest.current.onHoldLine?.(lineIndex), []);
  const onCopyLine = useCallback((lineIndex: number) => latest.current.onCopyLine?.(lineIndex), []);
  const onSayLine = useCallback((lineIndex: number) => latest.current.onSayLine?.(lineIndex), []);
  const onToggleIgnoreLine = useCallback((lineIndex: number) => latest.current.onToggleIgnoreLine?.(lineIndex), []);
  const onChangeLineLanguage = useCallback((lineIndex: number) => latest.current.onChangeLineLanguage?.(lineIndex), []);
  const onEditLineTranslation = useCallback((lineIndex: number) => latest.current.onEditLineTranslation?.(lineIndex), []);
  const onEditLine = useCallback((lineIndex: number) => latest.current.onEditLine?.(lineIndex), []);
  const onPlayLine = useCallback((lineIndex: number) => latest.current.onPlayLine?.(lineIndex), []);
  const onRevealOriginal = useCallback((lineIndex: number) => latest.current.onRevealOriginal?.(lineIndex), []);

  const renderLine = (lineIndex: number) => props.onlyLines && !props.onlyLines.has(lineIndex) ? null : (
    <View
      key={lineIndex}
      collapsable={false}
      style={lineIndex === props.playingLineIndex ? styles.playingLine : lineIndex === props.foundLineIndex ? styles.foundLine : undefined}
      ref={(view) => {
        if (view) lineRefs.current.set(lineIndex, view);
        else lineRefs.current.delete(lineIndex);
      }}
    >
      <MemoLyricsLine
        {...props}
        onTranslationPress={onTranslationPress}
        onRevealOriginal={onRevealOriginal}
        onHoldLine={props.onHoldLine ? onHoldLine : undefined}
        onCopyLine={props.onCopyLine ? onCopyLine : undefined}
        onSayLine={props.onSayLine ? onSayLine : undefined}
        onEditLine={props.onEditLine ? onEditLine : undefined}
        onToggleIgnoreLine={props.onToggleIgnoreLine ? onToggleIgnoreLine : undefined}
        onChangeLineLanguage={props.onChangeLineLanguage ? onChangeLineLanguage : undefined}
        onEditLineTranslation={props.onEditLineTranslation ? onEditLineTranslation : undefined}
        isLineIgnored={undefined}
        // Made anew each time Learn is drawn, which drew every line again (LYR-513)
        footer={undefined}
        timeScroll={undefined}
        lineMenu={undefined}
        glass={undefined}
        lineIgnored={props.isLineIgnored?.(lines[lineIndex].original)}
        onPlayLine={props.onPlayLine ? onPlayLine : undefined}
        line={lines[lineIndex]}
        lineIndex={lineIndex}
      />
    </View>
  );

  // Lines inside a section go in its box, the blank lines between sections stay outside
  const content: ReactNode[] = [];
  let sectionIndex = 0;
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const section = sections[sectionIndex];
    if (section?.start !== lineIndex) {
      content.push(renderLine(lineIndex));
      continue;
    }
    const sectionLines: ReactNode[] = [];
    for (let i = section.start; i <= section.end; i++) sectionLines.push(renderLine(i));
    // A section with none of the lines shown is left out
    if (sectionLines.every((line) => line === null)) {
      lineIndex = section.end;
      sectionIndex++;
      continue;
    }
    content.push(<SectionBox key={`section-${lineIndex}`} section={section}>{sectionLines}</SectionBox>);
    lineIndex = section.end;
    sectionIndex++;
  }

  return (
    <GlassScroll
      glass={props.glass}
      ref={scrollRef}
      style={[styles.lyricsScroll, hidden && { opacity: 0 }]}
      contentContainerStyle={[styles.lyricsContent, bottomInset > 0 && { paddingBottom: 40 + bottomInset }]}
      onLayout={(event) => {
        viewportHeightRef.current = event.nativeEvent.layout.height;
        reportVisibleSoon();
        if (centeringRef.current !== null) centerSoon();
      }}
      // Scrolling by hand stops the line being brought back to the middle
      onScrollBeginDrag={() => {
        overMenu.dragged();
        centeringRef.current = null;
        holdTimeScroll();
      }}
      onContentSizeChange={(_w, h) => {
        contentHeightRef.current = h;
        if (h > 0 && lines.length > 0) restoreScroll();
        overMenu.resized();
        reportVisibleSoon();
      }}
      onScroll={(event) => {
        scrollYRef.current = event.nativeEvent.contentOffset.y;
        // A mouse wheel on web starts no drag
        if (Platform.OS === 'web' && timeScrolling && isHandScroll(scrollYRef.current, ownScrollsRef.current)) holdTimeScroll();
        // A finger's throw keeps scrolling after it lifts
        else if (Date.now() - handScrollRef.current < HAND_SCROLL_HOLD_MS) handScrollRef.current = Date.now();
        reportVisibleSoon();
        // Where the held line alone is scrolled to isn't where the song was left
        const songMoves = timeScrolling && Date.now() - handScrollRef.current >= HAND_SCROLL_HOLD_MS;
        if (scrollKey && !props.lineMenu && !songMoves && restoredRef.current === scrollKey) setScrollPosition(scrollKey, event.nativeEvent.contentOffset.y);
      }}
      // On web, told of each movement while scrolling by time, so a wheel isn't overruled
      scrollEventThrottle={Platform.OS === 'web' && timeScrolling ? 16 : 200}
    >
      <View ref={contentRef} collapsable={false}>
        {content}
      </View>
      {props.footer}
    </GlassScroll>
  );
}

const styles = StyleSheet.create({
  lyricsScroll: {
    flex: 1,
  },
  lyricsContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 40,
  },
  foundLine: {
    marginHorizontal: -6,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(108, 92, 231, 0.18)',
  },
  playingLine: {
    marginHorizontal: -6,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(29, 185, 84, 0.12)',
  },
  originalLine: {
    zIndex: 1,
  },
  lineBlock: {
    marginBottom: 6,
  },
  noteRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 2,
  },
  noteIcon: { marginTop: 3 },
  noteText: {
    flex: 1,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  sectionBox: {
    borderWidth: 1,
    borderRadius: 10,
    marginTop: 10,
    marginBottom: 4,
    marginHorizontal: -10,
    paddingHorizontal: 9,
    paddingTop: 14,
    paddingBottom: 4,
  },
  sectionLabel: {
    position: 'absolute',
    top: -10,
    left: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 1,
    backgroundColor: Colors.background,
  },
  sectionLabelText: {
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  hiddenLine: {
    color: Colors.text,
    paddingVertical: 4,
  },
  romanizedHold: { alignSelf: 'flex-start' },
  romanizedLine: {
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  translationLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 1,
  },
  translationIcon: {
    width: 16,
    height: 16,
    borderRadius: 3,
    marginTop: 4,
  },
  translationLabel: {
    color: Colors.textSecondary,
    fontWeight: '600',
    marginBottom: 1,
  },
  translationLine: {
    flexShrink: 1,
    color: Colors.primaryLight,
    marginTop: 2,
  },
  translationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  // A flag sits on the translation's first baseline instead of a guessed offset from its top
  translationRowBaseline: {
    alignItems: 'baseline',
  },
  translationFlag: {},
  translationContainer: {
    alignSelf: 'flex-start',
    marginHorizontal: -4,
    paddingHorizontal: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  blurredContainer: {
    backgroundColor: Colors.surfaceLight,
  },
  highlightedText: {
    color: Colors.text,
    backgroundColor: 'rgba(108, 92, 231, 0.45)',
  },
  blurredText: {
    filter: 'blur(5px)',
  },
});
