import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { makeKnownListChecker } from './knownList';
import { normalizePartOfSpeech } from './partOfSpeech';
import { getWiktionaryDefinitions, getWiktionaryPronunciation, readWiktionaryBaseForm } from './wiktionary';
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

// How long after each failed read a base form is asked for again
const RETRY_MS = [3_000, 10_000, 30_000];

/**
 * A word's base form from Wiktionary. A read that fails, e.g. on a phone changing networks, is tried again for as
 * long as `wanted`: the word used to go without its base form until another word was opened (LYR-500)
 */
export async function findBaseForm(word: string, language: string, wanted: () => boolean = () => true): Promise<string | undefined> {
  for (const wait of RETRY_MS) {
    try {
      return await readWiktionaryBaseForm(word, language);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (!wanted()) return undefined;
    }
  }
  return readWiktionaryBaseForm(word, language).catch(() => undefined);
}

/**
 * Sets a saved word's base form when Wiktionary says it's only a form of that word, saving the base word
 * first if it isn't saved yet. Resolves true when it was set, before the base word's own meaning is read.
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

const filling = new Map<string, Promise<void>>();

/** Resolves once the base form set for a word has its own meaning, when it was saved just now */
export async function baseFormFilled(wordId: string): Promise<void> {
  const baseId = useStore.getState().words.find((w) => w.id === wordId)?.baseId;
  if (baseId) await filling.get(baseId);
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
  const lemma = await findBaseForm(entry.word, language, () => !!find());
  const form = find();
  if (!lemma || !form) return false;

  const writes: Promise<unknown>[] = [];
  let base = findSavedWord(useStore.getState().words, lemma, language);
  const isNew = !base;
  if (!base) {
    const { addOrUpdateWord, knownLists } = useStore.getState();
    // The meaning the form was seen with, so the base isn't given another one
    const seen = form.contexts?.find((c) => c.definition);
    // In memory at once: the write to storage waits a moment, which the link doesn't (LYR-500)
    writes.push(addOrUpdateWord(
      lemma,
      language,
      undefined,
      seen?.definition ? [{ context: '', definition: seen.definition, partOfSpeech: normalizePartOfSpeech(seen.partOfSpeech) }] : [],
      makeKnownListChecker(knownLists)(lemma, language) ? 'Known' : 'Seen'
    ));
    base = findSavedWord(useStore.getState().words, lemma, language);
  }
  // The same word, e.g. a form merged into its base earlier
  const linked = !!base && base.id !== wordId && !!find();
  if (linked) writes.push(useStore.getState().linkForms([wordId], base!.id));
  // Its meaning and IPA come after, as reading them takes several more requests
  if (base && isNew) {
    const { id } = base;
    filling.set(id, fillBase(id).catch(() => {}).finally(() => filling.delete(id)));
  }
  void Promise.all(writes).catch((e) => console.error('Failed to save a base form', e));
  return linked;
}

/** Gives a base word saved just now its meaning, IPA and recordings from Wiktionary in one change, each only while it has none */
async function fillBase(baseId: string): Promise<void> {
  const find = () => useStore.getState().words.find((w) => w.id === baseId);
  const { word, language } = find()!;
  const [definitions, pronunciation] = await Promise.all([getWiktionaryDefinitions(word, language), getWiktionaryPronunciation(word, language)]);
  const now = find();
  if (!now) return;
  const first = definitions?.[0];
  const changes: Partial<WordEntry> = {
    ...(first && !now.contexts?.length && { contexts: [{ context: '', definition: first.text, partOfSpeech: normalizePartOfSpeech(first.partOfSpeech) }] }),
    ...(pronunciation?.ipa[0] && !now.pronunciation && { pronunciation: pronunciation.ipa[0] }),
    ...(pronunciation?.audio?.length && !now.audio?.length && { audio: pronunciation.audio }),
  };
  if (Object.keys(changes).length) await useStore.getState().updateWordEntry(baseId, changes);
}
