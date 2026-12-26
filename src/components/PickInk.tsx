import { useCallback, useSyncExternalStore, type ReactNode } from 'react';
import { View } from 'react-native';
import { Colors, Tint } from '../constants/theme';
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

/** A word's frame: '' for none, else whether it's open towards the word before and after it, e.g. ' after' */
export function outlineShape(picks: WordPicks<any> | undefined, word: string, line: number, token: number, selected: boolean): string {
  const dragged = picks?.draggedAt(line, token);
  if (dragged) return `${token > dragged.from ? 'before' : ''} ${token < dragged.to ? 'after' : ''}`;
  return selected || picks?.isLit(word, line, token) ? ' ' : '';
}

/**
 * The frame around a selected word (LYR-463): the tapped word, a picked one, or the words a finger is dragging
 * over, whose frames are open towards each other and reach over the space, so they read as one. It sits over the
 * word's text without taking room, so nothing moves when it shows.
 */
export function WordOutline({ picks, word, line, token, selected, height, reach, rtl }: {
  picks?: WordPicks<any>;
  word: string;
  line: number;
  token: number;
  /** The word is the screen's tapped word */
  selected: boolean;
  height: number;
  /** How far an open side reaches towards the next word */
  reach: number;
  rtl?: boolean;
}) {
  const subscribe = useCallback((listener: () => void) => (picks ? picks.onWord(word, line, listener) : () => {}), [picks, word, line]);
  const shapeOf = () => outlineShape(picks, word, line, token, selected);
  const shape = useSyncExternalStore(subscribe, shapeOf, shapeOf);
  if (!shape) return null;
  const [before, after] = shape.split(' ');
  const openLeft = !!(rtl ? after : before);
  const openRight = !!(rtl ? before : after);
  return (
    <View
      pointerEvents="none"
      testID="word-outline"
      style={[
        {
          position: 'absolute',
          left: openLeft ? 0 : -OUTLINE_OUTSET,
          right: openRight ? -reach : -OUTLINE_OUTSET,
          // Short of the top: the meaning and IPA above a word overlap its line box
          bottom: 2,
          height: height - 6,
          borderWidth: OUTLINE_WIDTH,
          borderColor: Colors.selectionOutline,
          borderRadius: 6,
        },
        openLeft && { borderLeftWidth: 0, borderTopLeftRadius: 0, borderBottomLeftRadius: 0 },
        openRight && { borderRightWidth: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0 },
      ]}
    />
  );
}

const OUTLINE_WIDTH = 1.5;
const OUTLINE_OUTSET = 2;
