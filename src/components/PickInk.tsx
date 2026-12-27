import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { View, type TextStyle } from 'react-native';
import { Text } from './Text';
import { Colors, Tint } from '../constants/theme';
import { FRAME_PADDING_DEFAULT } from '../utils/framePadding';
import { frameHeight, frameSide, TIGHT_SIDE } from '../utils/frameGeometry';
import { gapToNext, type FrameBox } from '../utils/frameGap';
import type { WordPicks } from '../utils/wordPicks';

/**
 * The colored part of a word in a lyric line, drawn again by itself when the voice reading the page says it
 * (LYR-419), without drawing its line or the screen. Picking and dragging only draw its frame (WordOutline).
 */
export default function PickInk({ picks, word, line, token, draw }: {
  picks: WordPicks<any>;
  /** The word in lower case, as it's picked; '' for a token with no word */
  word: string;
  line: number;
  token: number;
  draw: (said?: boolean) => ReactNode;
}) {
  const subscribe = useCallback((listener: () => void) => picks.onWord(word, line, listener), [picks, word, line]);
  const isSaid = () => picks.isSaid(line, token);
  const said = useSyncExternalStore(subscribe, isSaid, isSaid);
  return <>{draw(said)}</>;
}

/** Behind a word of the sentence the voice is saying (LYR-419): a soft band, solid under the word it's at */
export function SaidBand({ picks, line, token, height }: { picks: WordPicks<any>; line: number; token: number; height: number }) {
  const subscribe = useCallback((listener: () => void) => picks.onWord('', line, listener), [picks, line]);
  const isSaid = () => picks.isSaid(line, token);
  const said = useSyncExternalStore(subscribe, isSaid, isSaid);
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, backgroundColor: said ? Colors.primary : Tint.selected, borderRadius: said ? 4 : 0 }}
    />
  );
}

/**
 * A word's frame: '' for none, else whether it's open towards the word before and after it, e.g. ' after'.
 * `part` of `parts` is one piece of an elided word, e.g. l' of l'essence, which a drag joins to the other
 */
export function outlineShape(picks: WordPicks<any> | undefined, word: string, line: number, token: number, selected: boolean, part = 0, parts = 1): string {
  const dragged = picks?.draggedAt(line, token);
  if (dragged) return `${token > dragged.from || part > 0 ? 'before' : ''} ${token < dragged.to || part < parts - 1 ? 'after' : ''}`;
  return selected || picks?.isLit(word, line, token) ? ' ' : '';
}

/** The frames on screen, by line, for an open side to find the next one */
const frameBoxes = new WeakMap<WordPicks<any>, Map<number, Set<FrameBox>>>();

/**
 * How far the next word's box is from this one's, for a side open towards it: justified text and a meaning wider
 * than its word leave more than the space between words (LYR-498). Null until measured.
 */
function useGap(picks: WordPicks<any> | undefined, line: number, token: number, part: number, shape: string, rtl: boolean) {
  const node = useRef<View>(null);
  const [gap, setGap] = useState<number | null>(null);
  const [resized, setResized] = useState(0);
  const shown = !!shape;
  const open = shape.endsWith('after');
  // Before any measuring below, so the next word is found when both show at once
  useLayoutEffect(() => {
    if (!picks || !shown) return;
    let lines = frameBoxes.get(picks);
    if (!lines) frameBoxes.set(picks, (lines = new Map()));
    let boxes = lines.get(line);
    if (!boxes) lines.set(line, (boxes = new Set()));
    const box: FrameBox = { token, part, node };
    boxes.add(box);
    return () => {
      boxes.delete(box);
      if (!boxes.size && lines.get(line) === boxes) lines.delete(line);
    };
  }, [picks, line, token, part, shown]);
  useEffect(() => {
    if (!picks || !open) return;
    let live = true;
    const frame = requestAnimationFrame(() => {
      const boxes = frameBoxes.get(picks)?.get(line);
      if (boxes) gapToNext(boxes, { token, part, node }, rtl, (next) => live && setGap(next));
    });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [picks, line, token, part, rtl, open, resized]);
  const onLayout = useCallback(() => setResized((n) => n + 1), []);
  return { node, gap: open ? gap : null, onLayout };
}

/**
 * The frame around a selected word (LYR-463): the tapped word, a picked one, or the words a finger is dragging
 * over, whose frames are open towards each other and reach over the space between, so they read as one. It sits over the
 * word's text without taking room, so nothing moves when it shows.
 */
export function WordOutline({ picks, word, line, token, part = 0, parts = 1, selected, height, reach, rtl, leading, trailing, textStyle, padding = FRAME_PADDING_DEFAULT, letters = word, fontSize, space, tightBefore, tightAfter }: {
  picks?: WordPicks<any>;
  word: string;
  line: number;
  token: number;
  /** Which piece of an elided word this is, of how many */
  part?: number;
  parts?: number;
  /** The word is the screen's tapped word */
  selected: boolean;
  height: number;
  /** The space between words: how far an open side reaches until the next word is measured */
  reach: number;
  rtl?: boolean;
  /** Punctuation and footnote mark around the word, which stay outside its frame, measured with textStyle */
  leading?: string;
  trailing?: string;
  textStyle?: TextStyle;
  /** Display Settings' Selection padding */
  padding?: number;
  /** The word as written, whose ascenders and descenders the frame fits */
  letters?: string;
  fontSize: number;
  /** The space to the next word */
  space: number;
  /** No space on that side, e.g. before a hyphen */
  tightBefore?: boolean;
  tightAfter?: boolean;
}) {
  const subscribe = useCallback((listener: () => void) => (picks ? picks.onWord(word, line, listener) : () => {}), [picks, word, line]);
  const shapeOf = () => outlineShape(picks, word, line, token, selected, part, parts);
  const shape = useSyncExternalStore(subscribe, shapeOf, shapeOf);
  const { node, gap, onLayout } = useGap(picks, line, token, part, shape, !!rtl);
  if (!shape) return null;
  const [openBefore, openAfter] = shape.split(' ').map(Boolean);
  const openLeft = rtl ? openAfter : openBefore;
  const openRight = rtl ? openBefore : openAfter;
  // An open side reaches on to the next word, over whatever is there
  const before = !openBefore && leading ? leading : '';
  const after = !openAfter && trailing ? trailing : '';
  // Next to punctuation or a mark the side stays close, so it doesn't cover them
  const outset = frameSide(padding, space);
  const beforeSide = before || tightBefore ? TIGHT_SIDE : outset;
  const afterSide = after || tightAfter ? TIGHT_SIDE : outset;
  const tall = frameHeight({ letters, fontSize, lineHeight: height, padding, joined: openBefore || openAfter });
  // A little past the next frame's start: sides that only touch leave a hairline where the phone rounds them
  const towards = -(gap === null ? reach : gap + SEAM_OVERLAP);
  // Every width and corner is given in both states: a phone that only drops one of them can leave a side that
  // was open without its border but with its round corner, which looks cut off (LYR-498)
  const side = (open: boolean) => ({ width: open ? 0 : OUTLINE_WIDTH, radius: open ? 0 : OUTLINE_RADIUS });
  const left = side(openLeft);
  const right = side(openRight);
  const frame = (
    <View
      pointerEvents="none"
      testID="word-outline"
      style={{
        position: 'absolute',
        // Only the side towards the word after reaches: the one towards the word before is met by its frame
        left: openLeft ? (rtl ? towards : 0) : -(rtl ? afterSide : beforeSide),
        right: openRight ? (rtl ? 0 : towards) : -(rtl ? beforeSide : afterSide),
        bottom: tall.bottom,
        height: tall.height,
        borderColor: Colors.selectionOutline,
        borderTopWidth: OUTLINE_WIDTH,
        borderBottomWidth: OUTLINE_WIDTH,
        borderLeftWidth: left.width,
        borderRightWidth: right.width,
        borderTopLeftRadius: left.radius,
        borderBottomLeftRadius: left.radius,
        borderTopRightRadius: right.radius,
        borderBottomRightRadius: right.radius,
      }}
    />
  );
  // Unseen copies of the punctuation take its width, leaving the frame the word alone
  const room = (text: string) => !!text && <Text aria-hidden style={[textStyle, { opacity: 0 }]}>{text}</Text>;
  // The word's own box, which the word before measures to reach it
  return (
    <View
      ref={node}
      collapsable={false}
      onLayout={onLayout}
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, flexDirection: rtl ? 'row-reverse' : 'row' }}
    >
      {room(before)}
      <View style={{ flex: 1 }}>{frame}</View>
      {room(after)}
    </View>
  );
}

const OUTLINE_WIDTH = 1.5;
const OUTLINE_RADIUS = 6;
const SEAM_OVERLAP = 1;
