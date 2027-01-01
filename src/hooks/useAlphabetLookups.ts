import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Alphabet } from '../languages/alphabets';
import { useStore } from '../store/useStore';
import { getPreloadedWord, hasPreloadedIpa, isPreloadedIpaLoaded, loadPreloadedIpa, preloadedIpaKey } from '../utils/preloadedIpa';
import { alphabetLookup, savedAlphabetWords } from '../utils/alphabetLookup';
import { useBookPreload } from './useBookPreload';

const LANGUAGES = { russian: ['Russian'], korean: ['Korean'] };
const NOBODY = () => false;

export interface AlphabetLookup {
  ipa?: string;
  meaning?: string;
  /** Still being looked up */
  loading: boolean;
}

/**
 * IPA and meanings of words in an alphabet course: the saved word's, else read from Wiktionary for the
 * ones on screen and kept, as Learn does for a song's words. `paragraphs` has each row's words, as dictionaries
 * spell them; `stamp` changes whenever a lookup may answer differently
 */
export function useAlphabetLookups(alphabet: Alphabet, paragraphs: string[][], visible: { from: number; to: number } | null) {
  const showIpaBrackets = useStore((s) => s.showIpaBrackets);
  const words = useStore((s) => s.words);
  const saved = useMemo(() => savedAlphabetWords(alphabet, words), [alphabet, words]);

  const [cacheLoaded, setCacheLoaded] = useState(isPreloadedIpaLoaded);
  useEffect(() => {
    let open = true;
    if (!cacheLoaded) void loadPreloadedIpa().then(() => open && setCacheLoaded(true));
    return () => { open = false; };
  }, [cacheLoaded]);
  const isSaved = useCallback((word: string) => { const s = saved.get(word); return !!s?.ipa && !!s.meaning; }, [saved]);
  const { version } = useBookPreload({ paragraphs, visible, languages: LANGUAGES[alphabet.id], enabled: cacheLoaded, isSaved, isQuiet: NOBODY, isKnown: NOBODY });

  const lookUp = (word: string): AlphabetLookup => {
    const spelled = alphabet.spelling(word);
    return {
      ...alphabetLookup(saved, spelled, getPreloadedWord(alphabet.language, spelled), showIpaBrackets),
      loading: !hasPreloadedIpa(preloadedIpaKey(alphabet.language, spelled)),
    };
  };
  return { lookUp, stamp: `${version}|${cacheLoaded}|${showIpaBrackets}` };
}
