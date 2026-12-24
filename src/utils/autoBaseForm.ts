import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { makeKnownListChecker } from './knownList';
import { normalizePartOfSpeech } from './partOfSpeech';
import { getWiktionaryBaseForm, getWiktionaryDefinitions, getWiktionaryPronunciation } from './wiktionary';
import { findSavedWord } from './wordForms';

const running = new Map<string, Promise<boolean>>();

// Words whose base form was turned down before they were saved
const skipped = new Set<string>();
const skipKey = (word: string, language: string) => `${language.toLowerCase()}\u0000${word.toLowerCase()}`;
export const skipBaseForm = (word: string, language: string) => void skipped.add(skipKey(word, language));
export const isBaseFormSkipped = (word: string, language: string) => skipped.has(skipKey(word, language));

/** A word that can take a base form: not one already, without forms of its own, and none removed by hand */
const takesBase = (words: WordEntry[], entry: WordEntry) =>
  !entry.baseId && !entry.noAutoBase && !entry.forms?.length && !words.some((w) => w.baseId === entry.id);

/**
 * Sets a saved word's base form when Wiktionary says it's only a form of that word, saving the base word
 * first if it isn't saved yet. Resolves true when it was set.
 */
export function autoSetBaseForm(wordId: string): Promise<boolean> {
  let run = running.get(wordId);
  if (!run) {
    run = setBase(wordId)
      .catch(() => false)
      .finally(() => running.delete(wordId));
    running.set(wordId, run);
  }
  return run;
}

async function setBase(wordId: string): Promise<boolean> {
  const find = () => {
    const { words } = useStore.getState();
    const entry = words.find((w) => w.id === wordId);
    return entry && takesBase(words, entry) && !isBaseFormSkipped(entry.word, entry.language) ? entry : undefined;
  };
  const entry = find();
  if (!entry) return false;
  const { language } = entry;
  const lemma = await getWiktionaryBaseForm(entry.word, language);
  if (!lemma || !find()) return false;

  let base = findSavedWord(useStore.getState().words, lemma, language);
  if (!base) {
    // Its meaning and IPA come first, so the base is saved with them
    const [definitions, pronunciation] = await Promise.all([
      getWiktionaryDefinitions(lemma, language),
      getWiktionaryPronunciation(lemma, language),
    ]);
    if (!find()) return false;
    const { addOrUpdateWord, knownLists } = useStore.getState();
    base = findSavedWord(useStore.getState().words, lemma, language);
    if (!base) {
      // The meaning the form was seen with, so the base isn't given another one
      const seen = useStore.getState().words.find((w) => w.id === wordId)?.contexts.find((c) => c.definition);
      const first = seen?.definition ? { text: seen.definition, partOfSpeech: seen.partOfSpeech } : definitions?.[0];
      await addOrUpdateWord(
        lemma,
        language,
        pronunciation?.ipa[0],
        first ? [{ context: '', definition: first.text, partOfSpeech: normalizePartOfSpeech(first.partOfSpeech) }] : [],
        makeKnownListChecker(knownLists)(lemma, language) ? 'Known' : 'Seen'
      );
      base = findSavedWord(useStore.getState().words, lemma, language);
      if (base && pronunciation?.audio?.length) void useStore.getState().setWordAudio(base.id, pronunciation.audio);
    }
  }
  // The same word, e.g. a form merged into its base earlier
  if (!base || base.id === wordId || !find()) return false;
  await useStore.getState().linkForms([wordId], base.id);
  return true;
}
