import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSameLanguage } from '../constants/languages';
import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { makeKnownListChecker } from '../utils/knownList';
import { loadKnownLookups, rememberLookup } from '../utils/knownLookups';
import { peekSynonyms } from '../utils/meaningSynonyms';
import { meaningsKey } from '../utils/meaningsWiktionary';
import { fillPartsOfSpeech } from '../utils/partOfSpeech';
import { onPreloadedWord } from '../utils/preloadedIpa';
import { onWiktionaryRead, peekWiktionaryDefinitions, type WiktionaryDefinition } from '../utils/wiktionary';

// Spellings of the saved words, any case, made again when the words change
let indexed: { words: WordEntry[]; spellings: Set<string> } | null = null;
function savedSpellings(words: WordEntry[]): Set<string> {
  if (indexed?.words !== words) {
    indexed = { words, spellings: new Set(words.flatMap((w) => [w.word, ...(w.forms ?? [])]).map((w) => w.toLowerCase())) };
  }
  return indexed.spellings;
}

/**
 * Whether a word's lookup is worth keeping and syncing: it's saved, or on the language's known list. Saved in
 * any language: a song in several has a word's meanings read in each, to tell which one it's in
 */
export function isKnownWord(word: string, language: string): boolean {
  const { words, knownLists } = useStore.getState();
  return savedSpellings(words).has(word.toLowerCase()) || makeKnownListChecker(knownLists)(word, language);
}

/**
 * Finds the word types of a word's definitions saved before types were, from its meanings once they're read,
 * so the word quiz can offer wrong answers of the same type. Nothing is fetched for it (LYR-467)
 */
async function fillTypes(word: string, language: string, definitions: WiktionaryDefinition[]): Promise<void> {
  if (!definitions.length) return;
  for (const entry of useStore.getState().words) {
    if (entry.word !== word || !hasUntypedMeaning(entry) || !isSameLanguage(entry.language, language)) continue;
    // A meaning saved from a synonym has the type of what it's a synonym of (LYR-568)
    const contexts = fillPartsOfSpeech(entry.contexts, [...definitions, ...peekSynonyms(definitions, language)]);
    if (contexts) await useStore.getState().updateWordEntry(entry.id, { contexts });
  }
}

/** Whether a saved word has a meaning whose word type isn't known yet */
export const hasUntypedMeaning = (entry: WordEntry): boolean =>
  !!entry.contexts?.some((c) => c.definition?.trim() && !c.partOfSpeech);

let started = false;

/** Keeps what Wiktionary answers for known words from now on. Call it once the saved words are loaded */
export function startKnownWordLookups(): void {
  if (started) return;
  started = true;
  onWiktionaryRead(({ word, language, readAs = language, definitions, lemmas }) => {
    if (!isKnownWord(word, language)) return;
    rememberLookup({ word, language: readAs, definitions, lemmas });
    if (definitions) void fillTypes(word, language, definitions);
  });
  // A known-list word has no saved word to keep its IPA; one found in another language is left to this device
  onPreloadedWord(({ word, language, found }) => {
    if (found.ipa && isSameLanguage(found.language ?? language, language) && isKnownWord(word, language)) {
      rememberLookup({ word, language: found.readAs ?? language, definitions: found.definitions, ipa: found.ipa });
    }
  });
  void loadKnownLookups();
  // Left by the old lookup of every saved word in the background
  void AsyncStorage.removeItem('@lyricsionary_part_of_speech_checked').catch(() => {});
}

/** A word saved after its meanings were read this session: keeps them, so they aren't asked for again next time */
export function keepReadMeanings(entry: WordEntry): void {
  const definitions = peekWiktionaryDefinitions(entry.word, entry.language);
  if (!definitions) return;
  rememberLookup({ word: entry.word, language: meaningsKey(entry.language), definitions });
  if (hasUntypedMeaning(entry)) void fillTypes(entry.word, entry.language, definitions);
}
