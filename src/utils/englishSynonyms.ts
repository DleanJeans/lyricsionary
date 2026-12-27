import { sensesOf, synonymHeadwords, VERB_PREFIX } from './meaningSynonyms';
import { normalizePartOfSpeech } from './partOfSpeech';
import { synonymFamily } from './synonymFamily';
import { getSynonymPage, keptSynonymPage, loadSynonymPages, parseEnglishSenses, type SynonymSense } from './synonymPages';
import { wiktionaryRequestsWaiting } from './wiktionaryFetch';
import type { WiktionaryDefinition } from './wiktionary';

/** How many meanings of a word get their synonyms looked up, and how many synonyms each adds */
const MAX_GLOSSES = 5;
const MAX_SYNONYMS = 6;
/** Most synonyms added to one word's suggestions, so a word with many meanings doesn't get a wall of them */
const MAX_ADDED = 12;
/** And most synonyms of those (LYR-568) */
const MAX_DEEPER = 12;
/** Most pages asked for in one go for the deeper ones; the rest are read the next time the word is opened */
const MAX_DEEPER_REQUESTS = 24;

/** A meaning's synonyms on its own page, and those found by following them */
export interface MeaningSynonyms {
  direct: string[];
  /** A list per step further from the meaning */
  deeper: string[][];
}

/** The sense whose synonyms are suggested: the first that lists any, of the type given when the page has it */
const suggestedSense = (senses: SynonymSense[], partOfSpeech?: string): SynonymSense | undefined =>
  sensesOf(senses, normalizePartOfSpeech(partOfSpeech)).find((s) => s.words.length);

/**
 * The synonyms of the first sense that lists any in the English section of a rendered Wiktionary page
 * (the parse API's HTML), from the part of speech given when it has some, e.g. debase, demean, disgrace,
 * mortify, shame for "humiliate". Thesaurus links are left out.
 */
export const parseEnglishSynonyms = (html: string, partOfSpeech?: string): string[] =>
  suggestedSense(parseEnglishSenses(html), partOfSpeech)?.words.slice(0, MAX_SYNONYMS) ?? [];

export const synonymKey = (headword: string, partOfSpeech: string) => `${headword.toLowerCase()}|${partOfSpeech.toLowerCase()}`;

/**
 * The word's meaning suggestions with each short meaning's synonyms right after it, e.g. humiliate, debase,
 * demean..., and the synonyms of those at the end, so nothing moves away from under a finger as they come in. A
 * synonym already suggested, or the word itself, is not added again.
 */
export function withSynonyms(
  definitions: WiktionaryDefinition[],
  synonyms: Map<string, MeaningSynonyms>,
  word?: string,
  vietnamese = false
): WiktionaryDefinition[] {
  const seen = new Set(definitions.map((d) => d.text.trim().replace(VERB_PREFIX, '').toLowerCase()));
  if (word) seen.add(word.trim().toLowerCase());
  const result: WiktionaryDefinition[] = [];
  const add = (definition: WiktionaryDefinition, headword: string, words: string[], room: number): number => {
    let added = 0;
    for (const synonym of words) {
      if (added >= room) break;
      if (seen.has(synonym.toLowerCase())) continue;
      added++;
      seen.add(synonym.toLowerCase());
      // "to debase" beside "to humiliate", "we debase" beside "we humiliate"
      const prefix = definition.partOfSpeech.toLowerCase() === 'verb' ? definition.text.trim().match(VERB_PREFIX)?.[0] ?? '' : '';
      result.push({ partOfSpeech: definition.partOfSpeech, text: prefix + synonym, synonymOf: headword });
    }
    return added;
  };
  let room = MAX_ADDED;
  for (const definition of definitions) {
    result.push(definition);
    for (const headword of synonymHeadwords(definition.text, vietnamese)) {
      room -= add(definition, headword, synonyms.get(synonymKey(headword, definition.partOfSpeech))?.direct ?? [], room);
    }
  }
  let deeperRoom = MAX_DEEPER;
  const steps = Math.max(0, ...[...synonyms.values()].map((s) => s.deeper.length));
  // In the order they come in: a step further for every meaning at a time
  for (let step = 0; step < steps; step++) {
    for (const definition of definitions) {
      for (const headword of synonymHeadwords(definition.text, vietnamese)) {
        deeperRoom -= add(definition, headword, synonyms.get(synonymKey(headword, definition.partOfSpeech))?.deeper[step] ?? [], deeperRoom);
      }
    }
  }
  return result;
}

/**
 * Finds the synonyms of the first few short meanings (Vietnamese ones on Vietnamese Wiktionary), keyed by synonymKey, then the synonyms of those. `onFound` gets
 * what there is so far each time Wiktionary has to be waited for, and at the end; kept ones come in one go.
 */
export async function findSynonyms(
  definitions: WiktionaryDefinition[],
  onFound: (found: Map<string, MeaningSynonyms>) => void,
  cancelled: () => boolean = () => false,
  vietnamese = false
): Promise<void> {
  const wanted = new Map<string, { headword: string; partOfSpeech: string }>();
  for (const { text, partOfSpeech } of definitions) {
    for (const headword of synonymHeadwords(text, vietnamese)) {
      if (wanted.size < MAX_GLOSSES) wanted.set(synonymKey(headword, partOfSpeech), { headword, partOfSpeech });
    }
  }
  if (!wanted.size) return;
  await loadSynonymPages();

  const roots = new Map<string, { names: string[]; sense: SynonymSense }>();
  const found = new Map<string, MeaningSynonyms>();
  let told = 0;
  let count = 0;
  const tell = () => {
    if (count === told || cancelled()) return;
    told = count;
    onFound(new Map(found));
  };
  // A page kept from before is there at once; before waiting for one, what's found is shown
  const read = async (word: string) => {
    const kept = keptSynonymPage(word, vietnamese);
    if (kept) return kept;
    tell();
    return getSynonymPage(word, vietnamese).catch(() => undefined);
  };

  // One at a time, since Wikimedia turns away bursts of requests
  for (const [key, { headword, partOfSpeech }] of wanted) {
    let page = await read(headword);
    const names = [headword];
    let sense = page && suggestedSense(page.senses, partOfSpeech);
    if (!sense && page?.base) {
      names.push(page.base);
      page = await read(page.base);
      sense = page && suggestedSense(page.senses, partOfSpeech);
    }
    if (cancelled()) return;
    if (!sense) continue;
    roots.set(key, { names, sense });
    const direct = sense.words.filter((w) => !names.some((n) => n.toLowerCase() === w.toLowerCase())).slice(0, MAX_SYNONYMS);
    found.set(key, { direct, deeper: [] });
    count += direct.length;
  }

  const failed = new Set<string>();
  for (let requests = 0; ; ) {
    let next: { word: string; step: number } | undefined;
    count = 0;
    for (const [key, { names, sense }] of roots) {
      const { deeper, missing } = synonymFamily(names, sense, (word) => keptSynonymPage(word, vietnamese));
      const { direct } = found.get(key)!;
      // The ones past the first few of the meaning's own come before the ones found from them
      found.set(key, { direct, deeper: [sense.words.slice(MAX_SYNONYMS), ...deeper] });
      count += direct.length + found.get(key)!.deeper.flat().length;
      for (const page of missing) if (!failed.has(page.word) && (!next || page.step < next.step)) next = page;
    }
    if (!next || requests >= MAX_DEEPER_REQUESTS) break;
    tell();
    while (wiktionaryRequestsWaiting() > 0 && !cancelled()) await new Promise((resolve) => setTimeout(resolve, 500));
    if (cancelled()) return;
    requests++;
    if (!(await read(next.word))) failed.add(next.word);
    if (cancelled()) return;
  }
  tell();
}
