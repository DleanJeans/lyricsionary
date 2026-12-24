import { usePersistedState } from '../hooks/usePersistedState';
import { isSameLanguage } from '../constants/languages';

export const NATIVE_LANGUAGES_KEY = '@lyricsionary_native_languages';

export const isNativeLanguageList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'string');

/** Whether words in `language` are in one of the user's native languages (names or codes), so they aren't auto-fetched */
export function isNativeLanguage(language: string | undefined, native: readonly string[]): boolean {
  return !!language && native.some((n) => isSameLanguage(n, language));
}

/** The user's native languages (Settings): their words are never looked up in the background, only on a tap */
export const useNativeLanguages = () => usePersistedState<string[]>(NATIVE_LANGUAGES_KEY, [], isNativeLanguageList);
