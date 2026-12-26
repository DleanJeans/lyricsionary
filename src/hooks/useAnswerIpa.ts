import { firstIpa } from '../utils/ipaList';
import { getPreloadedIpa } from '../utils/preloadedIpa';
import { useWiktionaryPronunciation } from './useWiktionaryPronunciation';

/**
 * The IPA a review's result cards show, without slashes: the one saved with the word, else for a word saved
 * without any (e.g. picked in a book before its lookup came in) the one Learn or Read preloaded, else
 * Wiktionary's (LYR-410). It's looked up while the question is still up, from the same page as the recordings,
 * and only shown: nothing is saved to the word.
 */
export function useAnswerIpa(word: string, language: string, saved: string | undefined): string | undefined {
  const known = saved || getPreloadedIpa(language, word);
  const { ipa } = useWiktionaryPronunciation(word, language, { enabled: !known });
  return bareIpa(known || ipa[0]);
}

const bareIpa = (ipa: string | undefined): string | undefined => firstIpa(ipa).replace(/[/[\]]/g, '').trim() || undefined;
