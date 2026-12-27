import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLanguageNameFromCode, NO_LANGUAGE } from '../constants/languages';
import { setPersistedState } from '../hooks/usePersistedState';
import type { TextSource } from '../types';

export const WORDS_LANGUAGES_KEY = '@lyricsionary_words_languages';
const OPENED_KEY = '@lyricsionary_words_opened';

let queue: Promise<void> = Promise.resolve();
let last: string | null | undefined;

/**
 * Sets Words' language to the main (first) language of the text just opened. Only another one
 * than the last opened does, so a language picked by hand stays until then
 */
export function followOpenedLanguage(kind: TextSource, id: string, language: string | undefined): Promise<void> {
  queue = queue.then(async () => {
    const opened = `${kind}:${id}`;
    if (last === undefined) last = await AsyncStorage.getItem(OPENED_KEY);
    if (last === opened) return;
    last = opened;
    await AsyncStorage.setItem(OPENED_KEY, opened);
    const name = language?.trim() ? getLanguageNameFromCode(language.trim()) ?? language.trim() : '';
    if (!name || name.toLowerCase() === NO_LANGUAGE) return;
    await setPersistedState(WORDS_LANGUAGES_KEY, [name]);
  }).catch((e) => console.error('Failed to follow the opened language', e));
  return queue;
}
/** Resolves once every opening asked for so far is applied */
followOpenedLanguage.settled = () => queue;
