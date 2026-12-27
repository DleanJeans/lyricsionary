import { isTextSource } from '../utils/textSource';
import type { TextSource } from '../types';
import { usePersistedState } from './usePersistedState';

export const WORDS_SOURCE_KEY = '@lyricsionary_words_source';

/** Words' All | Songs | Books | Snippets, which its cards and the Top #n pill follow */
export const useWordsSource = () => usePersistedState<TextSource>(WORDS_SOURCE_KEY, 'all', isTextSource);
