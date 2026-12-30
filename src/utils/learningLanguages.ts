import { usePersistedState, watchPersistedState } from '../hooks/usePersistedState';
import { isNativeLanguageList } from './nativeLanguages';

/** The languages the user is learning (LYR-610): asked by the setup of a new profile, changed in Settings > Learning */
export const LEARNING_LANGUAGES_KEY = '@lyricsionary_learning_languages';

const NONE: string[] = [];
let current: string[] = NONE;
export const currentLearningLanguages = (): string[] => current;

export const useLearningLanguages = () => usePersistedState<string[]>(LEARNING_LANGUAGES_KEY, current, isNativeLanguageList);

let watching: Promise<void> | undefined;
/** Reads the list and keeps currentLearningLanguages in step; App waits for it, so a language list never opens without them */
export const watchLearningLanguages = (): Promise<void> =>
  (watching ??= watchPersistedState(LEARNING_LANGUAGES_KEY, isNativeLanguageList, (languages) => {
    current = languages;
  }));
