import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback } from 'react';
import { languageKey } from '../constants/languages';
import { useSnippets } from '../store/useSnippets';
import { useStore } from '../store/useStore';
import { isLetterProgress, LETTERS_KEY, type LetterProgress, type WordSources } from '../utils/letters';
import { useLearningLanguages } from '../utils/learningLanguages';
import { useRussianAlphabetSetting } from '../utils/russianAlphabet';
import { hasVoiceFor } from '../utils/voiceAvailable';
import { setPersistedState, usePersistedState } from './usePersistedState';

const NONE: LetterProgress = {};
const COMMON: string[] = require('../data/vocabTest/ru.json').words;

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

export const hasRussianVoice = () => hasVoiceFor('ru');

const isRussian = (language?: string) => !!language && languageKey(language) === 'russian';

/**
 * Whether the course shows, and changing it (LYR-636). Until it's switched on or off it shows for who learns Russian: a
 * Russian song, book, snippet or word, letters already met, or Russian among the languages being learned
 */
export function useShowsLetters(progress: LetterProgress): [boolean, (shown: boolean) => void] {
  const [setting, setSetting] = useRussianAlphabetSetting();
  const [learning] = useLearningLanguages();
  // Each answers yes or no, so a saved answer doesn't draw the review again
  const word = useStore((s) => s.words.some((w) => isRussian(w.language)));
  const song = useStore((s) => s.songs.some((x) => isRussian(x.originalLanguages?.[0])));
  const snippet = useSnippets((s) => s.snippets.some((x) => isRussian(x.language)));
  return [setting ?? (word || song || snippet || learning.some(isRussian) || Object.keys(progress).length > 0), setSetting];
}

/** Where practice words come from, read only when a quiz or a card asks for one */
export function useWordSources(): () => WordSources {
  return useCallback(() => {
    const { words, songs } = useStore.getState();
    return {
      saved: words.filter((w) => isRussian(w.language)).map((w) => ({ word: w.word, meaning: w.definitions?.[0]?.text ?? w.contexts?.find((c) => c.definition)?.definition })),
      lines: [
        ...songs.filter((s) => isRussian(s.originalLanguages?.[0])).flatMap((s) => s.originalLyrics.split('\n')),
        ...useSnippets.getState().snippets.filter((s) => isRussian(s.language)).flatMap((s) => s.text.split('\n')),
      ],
      common: COMMON,
    };
  }, []);
}

/** The 1,000 the course counts as readable, not the whole list */
export const commonRussianWords = COMMON.slice(0, 1000);
