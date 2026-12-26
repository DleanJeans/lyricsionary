import { useEffect, useState } from 'react';
import { useEmbeddedLookup } from '../navigation/embeddedLookup';
import type { WordEntry } from '../types';
import { lookupStep, SAVE_GRACE_MS } from '../utils/lookupQuiz';
import type { GuessSense } from '../utils/meaningGuess';
import { useMeaningGuess } from './useMeaningGuess';

/**
 * The tapped word's meaning quiz in Learn and the reader: under the word's card on the phone (LYR-335), and on
 * wide screens in the Word Editor's place, which it opens in after Skip or an answer (LYR-444).
 */
export function useLookupQuiz({ entry, sense, tap, isWide, enabled = true, coolingDown, unsavable, loading, givenAway }: {
  entry: WordEntry | null | undefined;
  sense: GuessSense | null;
  /** The tapped spot, so the next tap asks afresh */
  tap: string | null;
  isWide: boolean;
  enabled?: boolean;
  /** Not asked: saved within the hour, or the meaning is in sight */
  coolingDown: boolean;
  /** Ignored or on the known list, so a tap doesn't save it */
  unsavable: boolean;
  /** Its meaning is being fetched to save it */
  loading: boolean;
  /** The meaning is in sight */
  givenAway: boolean;
}) {
  const [openedTap, setOpenedTap] = useState<string | null>(null);
  const opened = isWide && !!tap && openedTap === tap;
  const guess = useMeaningGuess({ entry, sense, tap, enabled: enabled && !opened && !(isWide && unsavable), coolingDown });

  // A new word that isn't being looked up is about to be, or was just found and is being saved; one that
  // still isn't saved after a moment won't be (a phrase Wiktionary doesn't have)
  const [givenUpTap, setGivenUpTap] = useState<string | null>(null);
  const unsaved = isWide && enabled && !!tap && !entry && !unsavable;
  useEffect(() => {
    if (!unsaved || loading) return;
    const timer = setTimeout(() => setGivenUpTap(tap), SAVE_GRACE_MS);
    return () => clearTimeout(timer);
  }, [unsaved, loading, tap]);

  const step = lookupStep({
    isWide,
    tapped: !!tap,
    opened,
    asking: guess.active,
    saving: unsaved && givenUpTap !== tap,
    givenAway,
  });

  // Once the Word Editor is open for a tap no quiz takes its place, e.g. when its Meaning is set back to 0% there
  useEffect(() => {
    if (!tap) {
      setOpenedTap(null);
      setGivenUpTap(null);
    } else if (isWide && step === 'editor') setOpenedTap(tap);
  }, [tap, isWide, step]);

  const openEditor = () => {
    // The word may have been saved since it was tapped
    const { params, open } = useEmbeddedLookup.getState();
    if (params && entry && !params.wordId) open({ ...params, wordId: entry.id });
    setOpenedTap(tap);
  };

  return { ...guess, step, openEditor };
}
