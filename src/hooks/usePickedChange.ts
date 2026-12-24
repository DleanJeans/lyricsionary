import { startTransition, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { afterPaint } from '../utils/afterPaint';
import type { WordPicks } from '../utils/wordPicks';

/**
 * Setting or ignoring the picked words in Learn and the reader (LYR-330). It can change nearly every line, so it goes
 * in steps: the menu closes and the toast shows, then the words are saved, then the lines follow a few at a time while
 * taps and scrolls go through. The picked words stay lit until their lines show the change.
 *
 * `drawn` is what to draw the lines with: `lookups`, or the ones from before while a change is on its way.
 */
export function usePickedChange<L>(picks: WordPicks<any>, lookups: L): { drawn: L; changePicked: (save: () => void) => void } {
  const [before, setBefore] = useState<{ lookups: L } | null>(null);
  const latest = useRef(lookups);
  latest.current = lookups;
  const changePicked = useCallback((save: () => void) => {
    picks.release();
    const shown = { lookups: latest.current };
    setBefore((held) => held ?? shown);
    void afterPaint(() => {
      save();
      startTransition(() => setBefore(null));
    });
  }, [picks]);
  useLayoutEffect(() => {
    if (!before) picks.settle();
  }, [picks, before]);
  return { drawn: before ? before.lookups : lookups, changePicked };
}
