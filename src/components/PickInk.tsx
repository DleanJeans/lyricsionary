import { useCallback, useSyncExternalStore, type ReactNode } from 'react';
import type { WordPicks } from '../utils/wordPicks';

/**
 * The colored part of a word in a lyric line, drawn again by itself when the word is picked, let go or dragged
 * over (LYR-330), without drawing its line or the screen. `draw` is told whether to light the word.
 */
export default function PickInk({ picks, word, line, token, draw }: {
  picks: WordPicks<any>;
  /** The word in lower case, as it's picked; '' for a token with no word */
  word: string;
  line: number;
  token: number;
  draw: (lit: boolean) => ReactNode;
}) {
  const subscribe = useCallback((listener: () => void) => picks.onWord(word, line, listener), [picks, word, line]);
  const isLit = () => picks.isLit(word, line, token);
  return <>{draw(useSyncExternalStore(subscribe, isLit, isLit))}</>;
}
