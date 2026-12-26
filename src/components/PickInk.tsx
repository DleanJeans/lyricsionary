import { useCallback, useSyncExternalStore, type ReactNode } from 'react';
import { View } from 'react-native';
import { Colors, Tint } from '../constants/theme';
import type { WordPicks } from '../utils/wordPicks';

/**
 * The colored part of a word in a lyric line, drawn again by itself when the word is picked, let go, dragged
 * over (LYR-330) or said by the voice reading the page (LYR-419), without drawing its line or the screen. `draw`
 * is told whether to light the word, and whether the voice is saying it.
 */
export default function PickInk({ picks, word, line, token, draw }: {
  picks: WordPicks<any>;
  /** The word in lower case, as it's picked; '' for a token with no word */
  word: string;
  line: number;
  token: number;
  draw: (lit: boolean, said?: boolean) => ReactNode;
}) {
  const subscribe = useCallback((listener: () => void) => picks.onWord(word, line, listener), [picks, word, line]);
  const inkOf = () => (picks.isSaid(line, token) ? 'said' : picks.isLit(word, line, token) ? 'lit' : '');
  const ink = useSyncExternalStore(subscribe, inkOf, inkOf);
  return <>{draw(ink === 'lit', ink === 'said')}</>;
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
