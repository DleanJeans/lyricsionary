import { useEffect, useRef } from 'react';
import type { WordEntry } from '../types';
import { matchedMeaning, type GuessSense } from '../utils/meaningGuess';
import { fetchSynonyms, getMeaningSynonyms, peekSynonyms, type Meaning, type MeaningSynonym } from '../utils/meaningSynonyms';
import { onSynonyms } from '../utils/synonymPages';
import { getWiktionaryDefinitions } from '../utils/wiktionary';

/** A typed guess found among the synonyms: `of` is the meaning it's one of, undefined for the one asked about */
export interface SynonymGuess {
  of?: Meaning;
}

/** The word's meanings whose synonyms count: the one asked about, its other saved ones, then Wiktionary's */
export const guessMeanings = (entry: WordEntry, sense: GuessSense, definitions: Meaning[]): Meaning[] => [
  { text: sense.answer, partOfSpeech: sense.partOfSpeech },
  ...(entry.contexts ?? []).flatMap((c) => (c.definition?.trim() ? [{ text: c.definition, partOfSpeech: c.partOfSpeech }] : [])),
  ...(entry.definitions ?? []),
  ...definitions,
];

/**
 * The guess among the kept synonyms, those of the meaning asked about first (`asked`, its direct ones, whatever kind
 * of word it is), e.g. "enroll" for inscrivons, by way of "sign up"
 */
export function synonymGuess(typed: string, meanings: Meaning[], language: string | undefined, asked: string[] = []): SynonymGuess | undefined {
  if (asked.length && matchedMeaning(typed, asked)) return {};
  const synonyms = peekSynonyms(meanings, language);
  const isGuess = (s: MeaningSynonym) => !!matchedMeaning(typed, [s.text]);
  if (synonyms.some((s) => s.of === meanings[0] && isGuess(s))) return {};
  const found = synonyms.find(isGuess);
  // The one of several meanings listed together that it's a synonym of, as written there
  return found && { of: { ...found.of, text: matchedMeaning(found.word, [found.of.text]) ?? found.of.text } };
}

/**
 * The synonyms a typed guess may be (LYR-557), of any of the word's meanings and followed on from there (LYR-568),
 * looked up from when the question shows. `onRead` is called once they're all in, with what tells a synonym.
 */
export function useGuessSynonyms(entry: WordEntry, sense: GuessSense, onRead: (isSynonym: (text: string) => boolean) => void) {
  const run = useRef<{ find: (typed: string) => SynonymGuess | undefined; done: boolean; reading: Promise<void> } | null>(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  useEffect(() => {
    let cancelled = false;
    let asked: string[] = [];
    let meanings = guessMeanings(entry, sense, []);
    const find = (typed: string) => synonymGuess(typed, meanings, entry.language, asked);
    const read = async () => {
      const definitions = getWiktionaryDefinitions(entry.word, entry.language ?? '').catch(() => null);
      asked = await getMeaningSynonyms(sense.answer, sense.partOfSpeech, entry.language);
      meanings = guessMeanings(entry, sense, (await definitions) ?? []);
      await fetchSynonyms(meanings, entry.language, () => cancelled);
    };
    const state = { find, done: false, reading: Promise.resolve() };
    state.reading = read()
      .catch(() => {})
      .then(() => {
        state.done = true;
        if (!cancelled) onReadRef.current((text) => !!find(text));
      });
    run.current = state;
    return () => {
      cancelled = true;
    };
  }, []);

  /** The guess among the synonyms, waiting up to `ms` for the ones still being read */
  return async (typed: string, ms: number): Promise<SynonymGuess | undefined> => {
    const state = run.current;
    const first = state?.find(typed);
    if (!state || first || state.done) return first;
    return new Promise((resolve) => {
      let stop = () => {};
      const finish = () => {
        clearTimeout(timer);
        stop();
        resolve(state.find(typed));
      };
      const timer = setTimeout(finish, ms);
      stop = onSynonyms(() => {
        if (state.find(typed)) finish();
      });
      void state.reading.then(finish);
    });
  };
}
