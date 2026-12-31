import { useCallback, useEffect, useMemo, useState } from 'react';
import { dictionarySpelling } from '../languages/russianAlphabet';
import { useStore } from '../store/useStore';
import { getPreloadedWord, hasPreloadedIpa, isPreloadedIpaLoaded, loadPreloadedIpa, preloadedIpaKey } from '../utils/preloadedIpa';
import { russianLookup, savedRussianWords } from '../utils/russianLookup';
import { useBookPreload } from './useBookPreload';

const RUSSIAN = ['Russian'];
const NOBODY = () => false;

export interface RussianLookup {
  ipa?: string;
  meaning?: string;
  /** Still being looked up */
  loading: boolean;
}

/**
 * IPA and meanings of Russian words in the alphabet course: the saved word's, else read from Wiktionary for the
 * ones on screen and kept, as Learn does for a song's words. `paragraphs` has each row's words, as dictionaries
 * spell them; `stamp` changes whenever a lookup may answer differently
 */
export function useRussianLookups(paragraphs: string[][], visible: { from: number; to: number } | null) {
  const showIpaBrackets = useStore((s) => s.showIpaBrackets);
  const words = useStore((s) => s.words);
  const saved = useMemo(() => savedRussianWords(words), [words]);

  const [cacheLoaded, setCacheLoaded] = useState(isPreloadedIpaLoaded);
  useEffect(() => {
    let open = true;
    if (!cacheLoaded) void loadPreloadedIpa().then(() => open && setCacheLoaded(true));
    return () => { open = false; };
  }, [cacheLoaded]);
  const isSaved = useCallback((word: string) => { const s = saved.get(word); return !!s?.ipa && !!s.meaning; }, [saved]);
  const { version } = useBookPreload({ paragraphs, visible, languages: RUSSIAN, enabled: cacheLoaded, isSaved, isQuiet: NOBODY, isKnown: NOBODY });

  const lookUp = (word: string): RussianLookup => {
    const spelled = dictionarySpelling(word);
    return {
      ...russianLookup(saved, spelled, getPreloadedWord('Russian', spelled), showIpaBrackets),
      loading: !hasPreloadedIpa(preloadedIpaKey('Russian', spelled)),
    };
  };
  return { lookUp, stamp: `${version}|${cacheLoaded}|${showIpaBrackets}` };
}
