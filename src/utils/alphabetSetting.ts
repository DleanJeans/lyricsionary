import { usePersistedState, watchPersistedState } from '../hooks/usePersistedState';
import type { AlphabetId } from '../languages/alphabets';

/** Whether each alphabet course shows (LYR-636, LYR-661). Unset: it shows once there's something in its language */
export const ALPHABET_KEYS: Record<AlphabetId, string> = {
  russian: '@lyricsionary_russian_alphabet',
  korean: '@lyricsionary_korean_alphabet',
};

const isSwitch = (value: unknown): value is boolean | null => value === null || typeof value === 'boolean';

const current: Record<AlphabetId, boolean | null> = { russian: null, korean: null };

/** The switch in Settings > Learning; null until it's set there or by the setup of a new profile */
export const useAlphabetSetting = (id: AlphabetId) => usePersistedState<boolean | null>(ALPHABET_KEYS[id], current[id], isSwitch);

let watching: Promise<unknown> | undefined;
/** Read before the app draws, as Review asks its setup or not by it */
export const watchAlphabetSettings = (): Promise<unknown> =>
  (watching ??= Promise.all(
    (Object.keys(ALPHABET_KEYS) as AlphabetId[]).map((id) =>
      watchPersistedState(ALPHABET_KEYS[id], isSwitch, (shown) => {
        current[id] = shown;
      }),
    ),
  ));

const CYRILLIC = new Set(['Russian', 'Ukrainian', 'Bulgarian', 'Serbian', 'Macedonian', 'Kazakh', 'Mongolian']);

/** Whether a native language is written in Cyrillic, so its speakers mostly know the letters */
export const readsCyrillic = (language: string) => CYRILLIC.has(language);
