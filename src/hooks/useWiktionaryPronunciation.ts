import { useEffect, useState } from 'react';
import { getWiktionaryPronunciation, mayBorrowAudio, type WiktionaryAudio, type WiktionaryPronunciation } from '../utils/wiktionary';

interface Options {
  enabled?: boolean;
  /** Recordings a saved word already has; the page is skipped unless its IPA is needed too */
  savedAudio?: WiktionaryAudio[];
  needsIpa?: boolean;
}

interface Result extends WiktionaryPronunciation {
  /** False until the page loads (or fails), so an empty audio list isn't mistaken for "none" */
  loaded: boolean;
  /** True while the page is being fetched */
  pending: boolean;
}

const EMPTY: WiktionaryPronunciation = { ipa: [], audio: [] };

/** IPA and recordings from the word's Wiktionary page in the language; empty until they load */
export function useWiktionaryPronunciation(
  word: string | undefined,
  language: string | undefined,
  { enabled = true, savedAudio: saved, needsIpa = true }: Options = {}
): Result {
  // A French plural saved with none looks again: it may now take its base form's
  const savedAudio = saved?.length === 0 && word && language && mayBorrowAudio(word, language) ? undefined : saved;
  const [pronunciation, setPronunciation] = useState<WiktionaryPronunciation | null>(null);
  const [settled, setSettled] = useState(false);
  const skip = !!savedAudio && !needsIpa;
  const fetches = enabled && !skip && !!word && !!language;

  useEffect(() => {
    setPronunciation(null);
    setSettled(false);
    if (!fetches) return;
    let cancelled = false;
    getWiktionaryPronunciation(word, language).then((result) => {
      if (cancelled) return;
      setPronunciation(result ?? null);
      setSettled(true);
    });
    return () => {
      cancelled = true;
    };
  }, [word, language, fetches]);

  const pending = fetches && !settled;
  return withSavedAudio(pronunciation, savedAudio, pending);
}

/**
 * What the hook hands back: the page's pronunciation, with a saved word's own recordings in place of the page's.
 * Everything else the page gave stays, e.g. a Portuguese word's Brazilian and European IPA (`regional`).
 */
export function withSavedAudio(
  pronunciation: WiktionaryPronunciation | null,
  savedAudio: WiktionaryAudio[] | undefined,
  pending: boolean
): Result {
  if (savedAudio) return { ...(pronunciation ?? EMPTY), audio: savedAudio, loaded: true, pending };
  return { ...(pronunciation ?? EMPTY), loaded: pronunciation !== null, pending };
}
