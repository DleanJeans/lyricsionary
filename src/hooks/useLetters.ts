import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback } from 'react';
import { languageKey } from '../constants/languages';
import type { Alphabet } from '../languages/alphabets';
import { useSnippets } from '../store/useSnippets';
import { useStore } from '../store/useStore';
import { isLetterProgress, LETTERS_KEY, type LetterProgress, type WordSources } from '../utils/letters';
import { useLearningLanguages } from '../utils/learningLanguages';
import { useAlphabetSetting } from '../utils/alphabetSetting';
import { hasVoiceFor } from '../utils/voiceAvailable';
import { setPersistedState, usePersistedState } from './usePersistedState';

const NONE: LetterProgress = {};
const COMMON: Record<Alphabet['id'], () => string[]> = {
  russian: () => require('../data/vocabTest/ru.json').words,
  korean: () => require('../data/alphabet/ko.json').words,
};

let saving: Promise<unknown> = Promise.resolve();

/** Changes the saved progress, read fresh each time so an early or a second answer can't write over it */
export function saveLetters(change: (progress: LetterProgress) => LetterProgress): Promise<unknown> {
  saving = saving
    .then(async () => {
      const json = await AsyncStorage.getItem(LETTERS_KEY);
      const saved: unknown = json ? JSON.parse(json) : NONE;
      await setPersistedState(LETTERS_KEY, change(isLetterProgress(saved) ? saved : NONE));
    })
    // Text that can't be read is left alone rather than written over
    .catch((e) => console.error('Failed to save the letters', e));
  return saving;
}

export function useLetters(): LetterProgress {
  return usePersistedState<LetterProgress>(LETTERS_KEY, NONE, isLetterProgress)[0];
}

export const hasAlphabetVoice = (alphabet: Alphabet) => hasVoiceFor(alphabet.code);

/**
 * Whether a course shows, and changing it (LYR-636). Until it's switched on or off it shows for who learns its language:
 * a song, book, snippet or word in it, letters already met, or the language among those being learned
 */
export function useShowsLetters(alphabet: Alphabet, progress: LetterProgress): [boolean, (shown: boolean) => void] {
  const [setting, setSetting] = useAlphabetSetting(alphabet.id);
  const [learning] = useLearningLanguages();
  const is = (language?: string) => !!language && languageKey(language) === alphabet.id;
  // Each answers yes or no, so a saved answer doesn't draw the review again
  const word = useStore((s) => s.words.some((w) => is(w.language)));
  const song = useStore((s) => s.songs.some((x) => is(x.originalLanguages?.[0])));
  const snippet = useSnippets((s) => s.snippets.some((x) => is(x.language)));
  return [setting ?? (word || song || snippet || learning.some(is) || alphabet.all.some((c) => progress[c])), setSetting];
}

/** Where practice words come from, read only when a quiz or a card asks for one */
export function useWordSources(): (alphabet: Alphabet) => WordSources {
  return useCallback((alphabet: Alphabet) => {
    const { words, songs } = useStore.getState();
    const is = (language?: string) => !!language && languageKey(language) === alphabet.id;
    return {
      saved: words.filter((w) => is(w.language)).map((w) => ({ word: w.word, meaning: w.definitions?.[0]?.text ?? w.contexts?.find((c) => c.definition)?.definition })),
      lines: [
        ...songs.filter((s) => is(s.originalLanguages?.[0])).flatMap((s) => s.originalLyrics.split('\n')),
        ...useSnippets.getState().snippets.filter((s) => is(s.language)).flatMap((s) => s.text.split('\n')),
      ],
      common: COMMON[alphabet.id](),
    };
  }, []);
}

/** The 1,000 a course counts as readable, not the whole list */
export const commonWords = (alphabet: Alphabet) => COMMON[alphabet.id]().slice(0, 1000);
