import { usePersistedState, watchPersistedState } from '../hooks/usePersistedState';

/** Whether the Russian alphabet course shows (LYR-636). Unset: it shows once there's something Russian */
export const RUSSIAN_ALPHABET_KEY = '@lyricsionary_russian_alphabet';

const isSwitch = (value: unknown): value is boolean | null => value === null || typeof value === 'boolean';

let current: boolean | null = null;

/** The switch in Settings > Learning; null until it's set there or by the setup of a new profile */
export const useRussianAlphabetSetting = () => usePersistedState<boolean | null>(RUSSIAN_ALPHABET_KEY, current, isSwitch);

let watching: Promise<void> | undefined;
/** Read before the app draws, as Review asks its setup or not by it */
export const watchRussianAlphabet = (): Promise<void> =>
  (watching ??= watchPersistedState(RUSSIAN_ALPHABET_KEY, isSwitch, (shown) => {
    current = shown;
  }));

const CYRILLIC = new Set(['Russian', 'Ukrainian', 'Bulgarian', 'Serbian', 'Macedonian', 'Kazakh', 'Mongolian']);

/** Whether a native language is written in Cyrillic, so its speakers mostly know the letters */
export const readsCyrillic = (language: string) => CYRILLIC.has(language);
