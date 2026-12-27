import { useContext, useEffect, useState } from 'react';
import { afterPaint } from '../utils/afterPaint';
import { StoreHiddenContext } from './useStoreWhileShown';

/**
 * For the sidebar's parts, which are drawn while it's still closed (LYR-534): false until it has been on screen, so
 * the app's start doesn't go through every saved word, and until what's kept from last time is drawn.
 */
export function useReadyToCount(): boolean {
  const hidden = useContext(StoreHiddenContext);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready || hidden) return;
    let live = true;
    void afterPaint(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, [ready, hidden]);
  return ready;
}
