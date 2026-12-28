import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, TouchableOpacity, StyleSheet, Platform, StyleProp, TextStyle, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { sidebarFirst } from '../navigation/sidebarGesture';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import type { HighlightPart } from '../types';
import { Colors } from '../constants/theme';
import { findDefinitionOccurrences, findMeaningHighlight, findPickedHighlight } from '../utils/definitionHighlight';
import { useSynonyms } from '../utils/meaningSynonyms';
import { splitDashedWords } from '../utils/cleanLyrics';
import { partWordRect, solidRunBoxes } from '../utils/solidRunBoxes';
import { liveRects, measuredRect, type MeasuredRect } from '../utils/liveRects';
import { useSwipeBack } from './SwipeBack';
import { isOnWords, isSwipeBack } from '../utils/swipeBack';

interface SelectableTranslationProps {
  translation: string;
  // The picked words and where they start in the translation: one part, or more for words apart.
  // `added` when a single word was added or dropped, leaving the others
  onSelect: (parts: HighlightPart[], added?: boolean) => void;
  // Words picked to highlight that aren't `value` as one piece
  highlight?: HighlightPart[];
  // A pick that's there more than once was moved to its next match
  onMove?: (part: HighlightPart) => void;
  // The current definition, highlighted where it appears in the translation.
  value?: string;
  // Where the definition was picked, so a word that's there twice highlights the one tapped
  valueAt?: number;
  /** The language of the word, whose meaning's synonyms are looked up in (LYR-561) */
  language?: string;
  style?: StyleProp<TextStyle>;
}

export interface WordRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// The space inside each side of a word's box
const WORD_PADDING = 2;
const HOLD_MS = 400;
// The iPhone app doesn't get the gesture handler's taps here (LYR-523), so each word is pressed like any button
// there, and the gesture handler only takes the drags
const PRESS_WORDS = Platform.OS === 'ios';

const EDGE_PUNCTUATION = /^[\s"'“”‘’«»„.,;:!?¡¿()[\]{}…\-–—]+|[\s"'“”‘’«»„.,;:!?¡¿()[\]{}…\-–—]+$/g;

export function findWordIndex(rects: (WordRect | undefined)[], x: number, y: number): number {
  let best = -1;
  let bestDistance = Infinity;
  rects.forEach((rect, index) => {
    if (!rect) return;
    // Rows matter more than columns so a drag stays on the line under the finger.
    const dx = x < rect.x ? rect.x - x : x > rect.x + rect.width ? x - rect.x - rect.width : 0;
    const dy = y < rect.y ? rect.y - y : y > rect.y + rect.height ? y - rect.y - rect.height : 0;
    const distance = dy * 10 + dx;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

// Tap a word, or drag across several, to pick it as the definition. Holding a word (or Ctrl/⌘-clicking
// it) adds or drops just that one, so words apart can be picked together.
export default function SelectableTranslation({ translation, onSelect, value, valueAt, highlight, onMove, language, style }: SelectableTranslationProps) {
  // A meaning the translation doesn't have is marked at a synonym of it (LYR-561)
  const meanings = value ? [{ text: value }] : [];
  const synonyms = useSynonyms(meanings, language, !!value && !highlight?.length && !findMeaningHighlight(translation, [value]));
  // Each word with its start offset in the translation, to map a highlight onto words.
  // Words split at spaces and dashes, so "desk chair" can be picked from "desk chair—even"
  const tokens = useMemo(() => splitDashedWords(translation), [translation]);
  const rects = useRef<(MeasuredRect | undefined)[]>([]);
  const swipeBack = useSwipeBack();
  const fromEmpty = useRef(false);
  // Where the words are drawn now: on web a reflow moves them without a new onLayout (utils/liveRects)
  const placed = (at: Parameters<typeof liveRects>[1]) => (rects.current = liveRects(rects.current, at));
  // Where the highlighted piece of a partly highlighted word is drawn inside it
  const pieces = useRef<({ x: number; width: number } | undefined)[]>([]);
  const dragStart = useRef(-1);
  const [selection, setSelection] = useState<[number, number] | null>(null);
  const [dragging, setDragging] = useState(false);
  // Bumped when a word's box moves, so the solid highlight boxes are drawn again from the new positions
  const [, setLayoutTick] = useState(0);

  // The words from one to another as a part, without the punctuation around them
  const partOf = (from: number, to: number): HighlightPart | null => {
    // As written between the words, so "chair—even" isn't picked as "chair— even"
    const joined = translation.slice(tokens[from].start, tokens[to].start + tokens[to].text.length).replace(/\s+/g, ' ');
    const text = joined.replace(EDGE_PUNCTUATION, '');
    // Skip the punctuation cut off the front, like the quote in "“the"
    const leading = joined.length - joined.replace(/^[\s"'“”‘’«»„.,;:!?¡¿()[\]{}…\-–—]+/, '').length;
    return text ? { at: tokens[from].start + leading, text } : null;
  };

  const commit = (start: number, end: number) => {
    const part = partOf(Math.min(start, end), Math.max(start, end));
    if (part) onSelect([part]);
  };

  // Adds or drops one word, keeping the other highlighted ones
  const toggle = (index: number) => {
    const picked = new Set(
      tokens.map((token, i) => i).filter((i) => highlights?.some(([start, stop]) => start < tokens[i].start + tokens[i].text.length && stop > tokens[i].start))
    );
    if (!picked.delete(index)) picked.add(index);
    const runs: [number, number][] = [];
    for (const i of [...picked].sort((a, b) => a - b)) {
      const last = runs[runs.length - 1];
      if (last && i === last[1] + 1) last[1] = i;
      else runs.push([i, i]);
    }
    onSelect(runs.map(([from, to]) => partOf(from, to)).filter((part): part is HighlightPart => !!part), true);
  };

  // The gesture events don't say which keys are down
  const modifier = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const note = (event: PointerEvent) => { modifier.current = event.ctrlKey || event.metaKey; };
    window.addEventListener('pointerdown', note, true);
    return () => window.removeEventListener('pointerdown', note, true);
  }, []);

  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((event, success) => {
      if (!success) return;
      const index = findWordIndex(placed(event), event.x, event.y);
      if (index < 0) return;
      if (modifier.current) toggle(index);
      else commit(index, index);
    });

  const hold = Gesture.LongPress()
    .runOnJS(true)
    .minDuration(HOLD_MS)
    .onStart((event) => {
      const index = findWordIndex(rects.current, event.x, event.y);
      if (index >= 0) toggle(index);
    });

  // Horizontal drags select; vertical ones fall through to the scroll view.
  const pan = sidebarFirst(Gesture.Pan())
    .runOnJS(true)
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart((event) => {
      const x = event.x - event.translationX;
      const y = event.y - event.translationY;
      const rectsNow = placed(event);
      fromEmpty.current = Platform.OS === 'ios' && !isOnWords(rectsNow, x, y);
      const index = fromEmpty.current ? -1 : findWordIndex(rectsNow, x, y);
      dragStart.current = index;
      if (index >= 0) setDragging(true);
      if (index >= 0) setSelection([index, Math.max(findWordIndex(placed(event), event.x, event.y), 0)]);
    })
    .onUpdate((event) => {
      if (dragStart.current < 0) return;
      const index = findWordIndex(placed(event), event.x, event.y);
      if (index >= 0) setSelection([dragStart.current, index]);
    })
    .onEnd((event) => {
      if (fromEmpty.current && isSwipeBack(event.translationX, event.velocityX)) swipeBack();
      if (dragStart.current < 0) return;
      const index = findWordIndex(placed(event), event.x, event.y);
      commit(dragStart.current, index >= 0 ? index : dragStart.current);
    })
    .onFinalize(() => {
      dragStart.current = -1;
      setDragging(false);
    });

  // While dragging show the words under the finger, otherwise where the definition appears.
  const highlights: Array<[number, number]> | null = dragging && selection
    ? [[
        tokens[Math.min(selection[0], selection[1])].start,
        tokens[Math.max(selection[0], selection[1])].start + tokens[Math.max(selection[0], selection[1])].text.length,
      ]]
    : findPickedHighlight(translation, { definition: value, definitionAt: valueAt, highlight }) ??
      findMeaningHighlight(translation, value ? [value] : [], synonyms);
  // Every word gets the same fixed line height, so the boxes of neighboring highlighted words are as
  // tall as each other. Without it Android sizes each word's text by its own glyphs (LYR-86).
  const baseStyle: TextStyle = StyleSheet.flatten([styles.text, style]) as TextStyle;
  const flatStyle = { ...baseStyle, lineHeight: baseStyle.lineHeight ?? Math.round((baseStyle.fontSize ?? 13) * 1.4), includeFontPadding: false };

  // A pick that appears more than once (the 's of "It's" and "there's") can move to its next match
  const movable = highlight?.length ? (highlight.length === 1 ? highlight[0].text : undefined) : value;
  const occurrences = movable && !dragging ? findDefinitionOccurrences(translation, movable) : [];
  const currentStart = highlights && !dragging ? highlights[0][0] : -1;
  const matchNext = () => {
    if (!movable || occurrences.length < 2) return;
    const next = occurrences.find((at) => at > currentStart) ?? occurrences[0];
    const part = { at: next, text: movable };
    if (onMove) onMove(part);
    else onSelect([part]);
  };

  // One solid box behind each run of highlighted words on a line, so two or more selected words read as
  // a single rectangle and not separate boxes with a seam between them, even when the last one is only
  // highlighted up to its punctuation, like "fact" of "fact—".
  const runBoxes = solidRunBoxes(
    tokens.map((token, index) => {
      const end = token.start + token.text.length;
      const range = highlights?.find(([start, stop]) => start < end && stop > token.start);
      const rect = rects.current[index];
      if (!range || !rect) return undefined;
      const from = Math.max(range[0], token.start) - token.start;
      const to = Math.min(range[1], end) - token.start;
      if (from === 0 && to === token.text.length) return rect;
      const piece = pieces.current[index];
      return piece ? partWordRect(rect, piece, from, to, token.text.length, WORD_PADDING) : undefined;
    }),
  );

  return (
    <GestureDetector gesture={PRESS_WORDS ? pan : Gesture.Race(pan, hold, tap)}>
      <View style={styles.container} accessibilityHint="Tap or drag across words to use them as the definition, hold a word to add or drop it">
        {runBoxes.map((box, index) => (
          <View key={`run${index}`} pointerEvents="none" style={[styles.runBox, { left: box.x, top: box.y, width: box.width, height: box.height }]} />
        ))}
        {tokens.map((token, index) => {
          const end = token.start + token.text.length;
          // Split phrases like "give much away" have a range per word
          const highlight = highlights?.find(([start, stop]) => start < end && stop > token.start);
          const from = highlight ? Math.max(highlight[0], token.start) - token.start : 0;
          const to = highlight ? Math.min(highlight[1], end) - token.start : 0;
          const covered = from < to;
          const whole = covered && from === 0 && to === token.text.length;
          const Word: React.ElementType = PRESS_WORDS ? Pressable : View;
          return (
            <Word
              key={index}
              {...(PRESS_WORDS && { onPress: () => commit(index, index), onLongPress: () => toggle(index), delayLongPress: HOLD_MS })}
              onLayout={(event: LayoutChangeEvent) => {
                const next = measuredRect(event);
                const old = rects.current[index];
                rects.current[index] = next;
                if (!old || old.x !== next.x || old.y !== next.y || old.width !== next.width || old.height !== next.height) setLayoutTick((tick) => tick + 1);
              }}
              style={[
                styles.word,
                covered && !whole && styles.wordPart,
                // Words written together, like never-ever, read without a space between their boxes
                tokens[index + 1]?.start === end && /[-‐‑]$/.test(token.text) && styles.wordJoined,
              ]}
            >
              {covered && !whole ? (
                // Part of a word, like the 've in I've. The marked piece is a box like a whole
                // word's, so its highlight is as tall as the others and not just the text line.
                <View style={styles.partRow}>
                  {from > 0 ? <Text style={[flatStyle, styles.partEdge]}>{token.text.slice(0, from)}</Text> : null}
                  <View
                    style={styles.partBox}
                    onLayout={(event) => {
                      const { x, width } = event.nativeEvent.layout;
                      const old = pieces.current[index];
                      pieces.current[index] = { x, width };
                      if (!old || old.x !== x || old.width !== width) setLayoutTick((tick) => tick + 1);
                    }}
                  >
                    <Text style={[flatStyle, styles.textSelected]}>{token.text.slice(from, to)}</Text>
                  </View>
                  {to < token.text.length ? <Text style={[flatStyle, styles.partEdge]}>{token.text.slice(to)}</Text> : null}
                </View>
              ) : (
                <Text style={[flatStyle, whole && styles.textSelected]}>{token.text}</Text>
              )}
            </Word>
          );
        })}
        {occurrences.length > 1 ? (
          <TouchableOpacity
            style={styles.matchNext}
            onPress={matchNext}
            accessibilityRole="button"
            accessibilityLabel={`Match the other "${movable}" in the translation`}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="swap-horizontal" size={14} color={Colors.textSecondary} />
            <Text style={styles.matchNextText}>{(occurrences.indexOf(currentStart) + 1) || 1}/{occurrences.length}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
  },
  word: {
    paddingHorizontal: WORD_PADDING,
    paddingVertical: 1,
  },
  wordPart: {
    paddingVertical: 0,
  },
  wordJoined: {
    marginRight: -2 * WORD_PADDING,
  },
  runBox: {
    position: 'absolute',
    backgroundColor: 'rgba(108, 92, 231, 0.35)',
    borderRadius: 4,
  },
  matchNext: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.textMuted,
  },
  matchNextText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  text: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  textSelected: {
    color: Colors.text,
  },
  partRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  partEdge: {
    paddingVertical: 1,
  },
  partBox: {
    paddingVertical: 1,
  },
});
