import { useCallback, useEffect, useRef, useState } from 'react';
import type { WordSenseData } from '../components/WordSenseList';
import { isHiddenBare, isHiddenBlank } from '../utils/hiddenBlankSense';
import { openContextUid } from '../utils/openContext';

/**
 * Which context card is open in Word Editor's Meanings tab, one at a time. The screen keeps it, as the Meanings section
 * above shows Wiktionary's suggestions only while no card does (LYR-629)
 */
export function useOpenContext(
  wordSenses: WordSenseData[],
  /** The card a lookup opened onto, open unless another one is tapped (LYR-259) */
  anchorUid: number | undefined,
  /** False when opened from the Words screen: no context is open until one is tapped */
  openByDefault: boolean,
  /** A card was folded with its arrow, and the page is drawn with it folded */
  onFolded: (uid: number) => void
) {
  const [openUid, setOpenUid] = useState<number | undefined>();
  const [foldedUid, setFoldedUid] = useState<number | undefined>();
  const shown = wordSenses.filter((b) => !isHiddenBlank(b) && !isHiddenBare(b, wordSenses));
  const uid = openContextUid(wordSenses, shown, { openUid, foldedUid, anchorUid, openByDefault });

  // Open a context as soon as it's added
  const previousCount = useRef(wordSenses.length);
  useEffect(() => {
    const last = wordSenses[wordSenses.length - 1];
    if (wordSenses.length > previousCount.current && last?.isNew) setOpenUid(last.uid);
    previousCount.current = wordSenses.length;
  }, [wordSenses]);

  // Only once drawn: folding brings back a line above the cards, which moves them
  const onFoldedRef = useRef(onFolded);
  onFoldedRef.current = onFolded;
  useEffect(() => {
    if (foldedUid !== undefined) onFoldedRef.current(foldedUid);
  }, [foldedUid]);

  return {
    /** The open card, if one is on the page */
    uid: shown.some((b) => b.uid === uid) ? uid : undefined,
    /** Whether the word has any card to open */
    hasCards: shown.length > 0,
    open: useCallback((next: number) => {
      setOpenUid(next);
      setFoldedUid(undefined);
    }, []),
    fold: useCallback((next: number) => setFoldedUid(next), []),
  };
}
