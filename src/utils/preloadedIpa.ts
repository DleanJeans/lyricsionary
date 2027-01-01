import AsyncStorage from '@react-native-async-storage/async-storage';
import { languageKey } from '../constants/languages';
import { persist } from '../services/storageWrites';
import { loadKnownLookups, onKnownLookup } from './knownLookups';
import { meaningsKey, splitMeaningsKey } from './meaningsWiktionary';
import { normalizePartOfSpeech } from './partOfSpeech';
import { seedWiktionaryDefinitions, WIKTIONARY_SUGGESTIONS_VERSION, type WiktionaryDefinition } from './wiktionary';

const STORAGE_KEY = '@lyricsionary_preloaded_ipa';
// Oldest lookups go first when the cache grows past this
const MAX_ENTRIES = 6000;

/**
 * IPA and meanings looked up from Wiktionary for words not saved yet, by song language and word, as Learn
 * preloads them. A word Wiktionary has nothing for is kept empty, asked again only after a restart; only
 * words with an IPA or a meaning are kept across restarts.
 */
export interface PreloadedWord {
  ipa: string;
  /** The meaning matching the line's translation where it was found, else the first meaning */
  definition?: string;
  partOfSpeech?: string;
  /** All the meanings Wiktionary gave, so tapping the word needn't ask again */
  definitions?: WiktionaryDefinition[];
  /** The lowercase spelling the IPA and first meanings are of, for a capitalized word its line means that way (LYR-673) */
  spelling?: string;
  /** The song language the word was found in, e.g. French in a German and French song */
  language?: string;
  /** meaningsKey the meanings were read under, when it isn't just the language: "english<vi" for Vietnamese ones (LYR-539) */
  readAs?: string;
  /** The WIKTIONARY_SUGGESTIONS_VERSION its meanings were read with */
  v?: number;
}
const cache = new Map<string, PreloadedWord>();
// Words whose meanings were read by an older version: still shown until Learn looks them up again, but not
// used in place of a lookup
const stale = new Set<string>();
let loading: Promise<void> | undefined;
// Goes up as words are added, so a list of them redraws only when there's something new
let version = 0;
export const preloadedIpaVersion = (): number => version;

/** Whether its meanings are from the Wiktionary the language is read on now, not from before Learn from was changed */
const isReadNow = (key: string, found: PreloadedWord): boolean => {
  const language = found.language ?? key.split('\u0000')[0];
  return (found.readAs ?? languageKey(language)) === meaningsKey(language);
};

export const preloadedIpaKey = (language: string | undefined, word: string) => `${languageKey(language ?? '')}\u0000${word}`;

// A known-list word another device looked up
onKnownLookup(({ word, language: readAs, ipa, definitions }) => {
  const { language, suffix } = splitMeaningsKey(readAs);
  const key = preloadedIpaKey(language, word);
  if (!ipa || hasPreloadedIpa(key)) return;
  const first = definitions?.[0];
  stale.delete(key);
  cache.set(key, {
    ipa,
    definition: first?.text,
    partOfSpeech: first ? normalizePartOfSpeech(first.partOfSpeech) : undefined,
    definitions: definitions?.length ? definitions : undefined,
    language,
    ...(suffix && { readAs }),
    v: WIKTIONARY_SUGGESTIONS_VERSION,
  });
  version++;
});

/** Reads the cache saved by earlier sessions, once, and what's kept about known words */
export function loadPreloadedIpa(): Promise<void> {
  loading ??= Promise.all([loadSaved(), loadKnownLookups()]).then(() => {
    loaded = true;
  });
  return loading;
}
let loaded = false;
/** Whether the cache is read already, so a page opened now draws with it at once */
export const isPreloadedIpaLoaded = (): boolean => loaded;

function loadSaved(): Promise<void> {
  return AsyncStorage.getItem(STORAGE_KEY)
    .then((json) => {
      if (!json) return;
      const saved: unknown = JSON.parse(json);
      if (!Array.isArray(saved)) return;
      for (const entry of saved) {
        const value = Array.isArray(entry) ? (entry[1] as Partial<PreloadedWord> | undefined) : undefined;
        if (typeof entry?.[0] === 'string' && typeof value?.ipa === 'string' && !cache.has(entry[0])) {
          const current = value.v === WIKTIONARY_SUGGESTIONS_VERSION;
          if (current && !value.spelling && Array.isArray(value.definitions) && value.language) seedWiktionaryDefinitions(entry[0].split('\u0000')[1] ?? '', value.readAs ?? value.language, value.definitions);
          if (!current) stale.add(entry[0]);
          version++;
          cache.set(entry[0], { ipa: value.ipa, definition: value.definition, partOfSpeech: value.partOfSpeech, language: value.language, readAs: value.readAs, spelling: value.spelling, definitions: Array.isArray(value.definitions) ? value.definitions : undefined, v: value.v });
        }
      }
    })
    .catch((e) => console.warn('Failed to load preloaded IPA', e));
}

export const getPreloadedWord = (language: string | undefined, word: string): PreloadedWord | undefined => {
  const key = preloadedIpaKey(language, word);
  const found = cache.get(key);
  // Its IPA stays while its meanings are read again
  if (found && !isReadNow(key, found)) return found.ipa ? { ipa: found.ipa, language: found.language } : undefined;
  return found && (found.ipa || found.definition) ? found : undefined;
};

export const getPreloadedIpa = (language: string | undefined, word: string): string | undefined =>
  getPreloadedWord(language, word)?.ipa || undefined;

/** Whether Learn already looked the word up with the current way of reading Wiktionary */
export const hasPreloadedIpa = (key: string): boolean => {
  const found = cache.get(key);
  return !!found && !stale.has(key) && isReadNow(key, found);
};

/** The preloaded word, only when its meanings were read the current way, so it can stand in for a lookup */
export const getFreshPreloadedWord = (language: string | undefined, word: string): PreloadedWord | undefined =>
  hasPreloadedIpa(preloadedIpaKey(language, word)) ? getPreloadedWord(language, word) : undefined;

const wordListeners = new Set<(preloaded: { word: string; language: string; found: PreloadedWord }) => void>();

/** Calls back with each word as it's preloaded, with the language of the line it's on */
export function onPreloadedWord(listener: (preloaded: { word: string; language: string; found: PreloadedWord }) => void): () => void {
  wordListeners.add(listener);
  return () => wordListeners.delete(listener);
}

/** Remembers a lookup, saving the ones with something found a moment later */
export function setPreloadedWord(key: string, word: PreloadedWord): void {
  cache.delete(key);
  stale.delete(key);
  cache.set(key, { ...word, v: WIKTIONARY_SUGGESTIONS_VERSION });
  version++;
  if (!word.ipa && !word.definition) return;
  const [language, name] = key.split('\u0000');
  // Another spelling's lookup isn't kept as the word's own
  if (!word.spelling) wordListeners.forEach((listener) => listener({ word: name, language, found: word }));
  void persist(STORAGE_KEY, () => JSON.stringify([...cache].filter(([, value]) => value.ipa || value.definition).slice(-MAX_ENTRIES)));
}
