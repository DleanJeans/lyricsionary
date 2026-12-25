import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLanguageNameFromCode, NO_LANGUAGE } from '../constants/languages';
import { setPersistedState } from '../hooks/usePersistedState';
import type { AppMode } from '../types';

export const WORDS_LANGUAGES_KEY = '@lyricsionary_words_languages';
export const WORDS_BOOK_LANGUAGES_KEY = '@lyricsionary_words_languages_books';
const OPENED_KEY = '@lyricsionary_words_opened';

let queue: Promise<void> = Promise.resolve();
let last: string | null | undefined;
let hasSwitch = false;

/** Whether Words shows its Songs | Books switch (wide web), told by the tab bar, as stores can't measure */
export function setHasSourceSwitch(shown: boolean) {
  hasSwitch = shown;
}

/**
 * Sets Words' language to the main (first) language of the song or book just opened. Only another one
 * than the last opened does, so a language picked by hand stays until then
 */
export function followOpenedLanguage(source: AppMode, id: string, language: string | undefined): Promise<void> {
  queue = queue.then(async () => {
    const opened = `${source}:${id}`;
    if (last === undefined) last = await AsyncStorage.getItem(OPENED_KEY);
    if (last === opened) return;
    last = opened;
    await AsyncStorage.setItem(OPENED_KEY, opened);
    const name = language?.trim() ? getLanguageNameFromCode(language.trim()) ?? language.trim() : '';
    if (!name || name.toLowerCase() === NO_LANGUAGE) return;
    // Wide web's Songs | Books switch gives each its own pick; elsewhere the songs' one is the only pick shown
    const keys = source === 'songs' ? [WORDS_LANGUAGES_KEY]
      : hasSwitch ? [WORDS_BOOK_LANGUAGES_KEY] : [WORDS_BOOK_LANGUAGES_KEY, WORDS_LANGUAGES_KEY];
    keys.forEach((key) => void setPersistedState(key, [name]));
  }).catch((e) => console.error('Failed to follow the opened language', e));
  return queue;
}
/** Resolves once every opening asked for so far is applied */
followOpenedLanguage.settled = () => queue;
