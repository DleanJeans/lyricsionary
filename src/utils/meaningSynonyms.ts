import { useEffect, useMemo, useState } from 'react';
import type { WordEntry } from '../types';
import { findMeaningHighlight } from './definitionHighlight';
import { readsVietnamese } from './meaningsWiktionary';
import { normalizePartOfSpeech, type PartOfSpeech } from './partOfSpeech';
import { synonymFamily } from './synonymFamily';
import {
  getSynonymPage, keptSynonymPage, loadSynonymPages, onSynonyms, synonymPagesLoaded, synonymsVersion,
  type SynonymPage, type SynonymSense,
} from './synonymPages';
import { wiktionaryRequestsWaiting } from './wiktionaryFetch';

/**
 * The synonyms Wiktionary gives a meaning, which the meaning quiz takes too (LYR-557), e.g. "endless" for
 * "eternal", and which a translation is searched for when it has none of a word's meanings (LYR-561). They're in the
 * meaning's own language: English Wiktionary's for an English meaning, the Vietnamese one's for a Vietnamese one
 * (Learn from, LYR-539). Synonyms of synonyms count too (LYR-568, synonymFamily.ts), after the direct ones.
 */

/** The most meanings of one answer looked up, e.g. "sinner; wrongdoer" has two */
const MAX_PARTS = 3;
// A meaning this long is an explanation, not a word with synonyms. Vietnamese writes each syllable apart
const MAX_WORDS = 3;
const MAX_SYLLABLES = 4;

const unique = (words: string[]) => [...new Set(words)];

/** What goes before a verb: its "to", or the person of a conjugated one, e.g. "we" for inscrivons, "you will" for amerai */
export const VERB_PREFIX = /^(?:to|(?:I|you|we)(?: will)?)\s+(?=\S)/i;

/** The words or short phrases of an answer to look up, e.g. "to sin; to err (old)" -> sin, err */
export function synonymHeadwords(answer: string, vietnamese: boolean): string[] {
  const max = vietnamese ? MAX_SYLLABLES : MAX_WORDS;
  return unique(
    answer
      .replace(/\([^)]*\)/g, ' ')
      .split(/[,;/]|\sor\s/)
      .map((part) => part.trim().replace(VERB_PREFIX, '').replace(/^(?:a|an|the)\s+(?=\S)/i, '').replace(/[.!?…]+$/, '').trim())
      .filter((part) => /^[\p{L}\p{M}' -]+$/u.test(part) && part.split(/\s+/).length <= max)
  ).slice(0, MAX_PARTS);
}

/** The senses of a meaning's type (all of them when it has none, or not that one) that people mean today */
export function sensesOf(senses: SynonymSense[], type: PartOfSpeech | undefined): SynonymSense[] {
  const same = senses.filter((s) => s.type === type);
  return (same.length ? same : senses).filter((s) => !s.old);
}

/** A meaning's page and its spellings: an inflected one, e.g. "carried", has its synonyms on its base form's page */
function keptRoot(word: string, type: PartOfSpeech | undefined, vietnamese: boolean): { names: string[]; page?: SynonymPage } {
  const page = keptSynonymPage(word, vietnamese);
  if (!page?.base || sensesOf(page.senses, type).some((s) => s.words.length)) return { names: [word], page };
  return { names: [word, page.base], page: keptSynonymPage(page.base, vietnamese) };
}

const without = (words: string[], names: string[]) => words.filter((w) => !names.some((n) => n.toLowerCase() === w.toLowerCase()));

/** The direct synonyms of a meaning from the pages kept, without its own spellings */
function keptDirect(word: string, type: PartOfSpeech | undefined, vietnamese: boolean): string[] {
  const { names, page } = keptRoot(word, type, vietnamese);
  return page ? unique(without(sensesOf(page.senses, type).flatMap((s) => s.words), names)) : [];
}

/** The synonyms further on from the pages kept, sense by sense, and the pages to read to find more */
function keptDeeper(word: string, type: PartOfSpeech | undefined, vietnamese: boolean): { deeper: string[]; missing: { word: string; step: number }[] } {
  const { names, page } = keptRoot(word, type, vietnamese);
  if (!page) return { deeper: [], missing: [] };
  const direct = new Set(keptDirect(word, type, vietnamese));
  const families = sensesOf(page.senses, type).map((sense) => synonymFamily(names, sense, (w) => keptSynonymPage(w, vietnamese)));
  return { deeper: unique(families.flatMap((f) => f.deeper.flat())).filter((w) => !direct.has(w)), missing: families.flatMap((f) => f.missing) };
}

/** Reads a meaning's own page, and its base form's; false when Wiktionary can't be reached */
async function readRoot(word: string, type: PartOfSpeech | undefined, vietnamese: boolean): Promise<boolean> {
  try {
    const { base } = await getSynonymPage(word, vietnamese);
    if (base && !keptRoot(word, type, vietnamese).page) await getSynonymPage(base, vietnamese);
    return true;
  } catch (error) {
    console.warn(`Synonym lookup failed for "${word}":`, error);
    return false;
  }
}

/**
 * The direct synonyms of a meaning of a word in `language`, without the answer's own words; [] when there are none or
 * Wiktionary can't be reached, in which case it's asked again next time
 */
export async function getMeaningSynonyms(answer: string, partOfSpeech: PartOfSpeech | undefined, language: string | undefined): Promise<string[]> {
  const vietnamese = readsVietnamese(language);
  const found: string[] = [];
  // One at a time, since Wikimedia turns away bursts of requests
  for (const word of synonymHeadwords(answer, vietnamese)) {
    if (await readRoot(word, partOfSpeech, vietnamese)) found.push(...keptDirect(word, partOfSpeech, vietnamese));
  }
  return unique(found);
}

/** A meaning to find in a translation, as saved or as Wiktionary lists it */
export interface Meaning {
  text: string;
  partOfSpeech?: string;
}

/** A synonym as a meaning of the same type (a verb's with "to", so its forms are found too) */
export interface MeaningSynonym {
  text: string;
  partOfSpeech: string;
  /** The meaning it's a synonym of, as given */
  of: Meaning;
  /** The word of it that was looked up, e.g. "sign up" of "to inscribe, sign up" */
  word: string;
  /** Found by following other synonyms: after the direct ones, and only where none of those will do */
  deeper?: true;
}

/** A word's meanings looked up for synonyms at most, its first ones */
const MAX_MEANINGS = 6;
/** Most pages asked for at a time to follow a word's synonyms; the rest are read the next time it's opened */
const MAX_DEEPER_REQUESTS = 24;
// The synonyms of "to", "it" or "so" would be found in almost any translation, mostly meaning something else
const FUNCTION_TYPES = new Set<PartOfSpeech>(['pronoun', 'preposition', 'conjunction', 'determiner', 'particle', 'numeral', 'interjection']);
const FUNCTION_WORDS = new Set('a an the to of in on at up out off for with by from as is be am are was do so no not or and but if it he she we you they i me my this that there here just too very'.split(' '));

/** Each word to look up for the meanings, once, with its meaning */
function lookedUp(meanings: Meaning[], vietnamese: boolean): { word: string; type: PartOfSpeech | undefined; of: Meaning }[] {
  const seen = new Set<string>();
  return meanings
    .map((of) => ({ of, text: of.text.trim(), type: normalizePartOfSpeech(of.partOfSpeech) }))
    .filter(({ text, type }) => {
      const bare = text.toLowerCase().replace(/^to\s+/, '');
      const key = `${type ?? ''}|${bare}`;
      if ((type && FUNCTION_TYPES.has(type)) || FUNCTION_WORDS.has(bare) || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_MEANINGS)
    .flatMap(({ of, text, type }) => synonymHeadwords(text, vietnamese).flatMap((word) => (FUNCTION_WORDS.has(word.toLowerCase()) ? [] : [{ word, type, of }])));
}

// Worked out once per meaning until more synonyms are kept: lists and lines ask again each time they're drawn
let peeked = new Map<string, { direct: string[]; deeper: string[] }>();
let peekedVersion = -1;
function peekWord(word: string, type: PartOfSpeech | undefined, vietnamese: boolean): { direct: string[]; deeper: string[] } {
  if (peekedVersion !== synonymsVersion()) {
    peeked = new Map();
    peekedVersion = synonymsVersion();
  }
  const key = `${vietnamese}|${type ?? ''}|${word}`;
  let found = peeked.get(key);
  if (!found) {
    const useful = (words: string[]) => words.filter((s) => s.length > 2 && !FUNCTION_WORDS.has(s.toLowerCase()));
    found = { direct: useful(keptDirect(word, type, vietnamese)), deeper: useful(keptDeeper(word, type, vietnamese).deeper) };
    peeked.set(key, found);
  }
  return found;
}

/**
 * The synonyms already looked up for a word's meanings, the direct ones first. It asks Wiktionary nothing, for lists
 * and lines that show many words at once
 */
export function peekSynonyms(meanings: Meaning[], language: string | undefined): MeaningSynonym[] {
  if (!synonymPagesLoaded()) {
    // Read once, however many words ask meanwhile; what's shown is drawn again then
    void loadSynonymPages();
    return [];
  }
  const vietnamese = readsVietnamese(language);
  const words = lookedUp(meanings, vietnamese).map(({ word, type, of }) => ({ word, type, of, ...peekWord(word, type, vietnamese) }));
  const asMeaning = (s: string, word: string, type: PartOfSpeech | undefined, of: Meaning): MeaningSynonym => ({
    text: type === 'verb' && !vietnamese ? `to ${s}` : s,
    partOfSpeech: type ?? '',
    of,
    word,
  });
  return [
    ...words.flatMap(({ direct, word, type, of }) => direct.map((s) => asMeaning(s, word, type, of))),
    ...words.flatMap(({ deeper, word, type, of }) => deeper.map((s) => ({ ...asMeaning(s, word, type, of), deeper: true as const }))),
  ];
}

const waitForTurn = async (cancelled: () => boolean) => {
  while (wiktionaryRequestsWaiting() > 0 && !cancelled()) await new Promise((resolve) => setTimeout(resolve, 500));
};

/**
 * Looks up the synonyms of an opened word's meanings, one at a time and after anything already waiting for Wiktionary:
 * the direct ones of every meaning, then the synonyms of those, the nearest first. `deeper` false stops at the direct ones.
 */
export async function fetchSynonyms(
  meanings: Meaning[],
  language: string | undefined,
  cancelled: () => boolean = () => false,
  { deeper = true } = {}
): Promise<void> {
  const vietnamese = readsVietnamese(language);
  const words = lookedUp(meanings, vietnamese);
  await loadSynonymPages();
  for (const { word, type } of words) {
    if (keptRoot(word, type, vietnamese).page) continue;
    await waitForTurn(cancelled);
    if (cancelled()) return;
    await readRoot(word, type, vietnamese);
  }
  if (!deeper) return;
  const failed = new Set<string>();
  for (let requests = 0; requests < MAX_DEEPER_REQUESTS; requests++) {
    let next: { word: string; step: number } | undefined;
    for (const { word, type } of words) {
      for (const page of keptDeeper(word, type, vietnamese).missing) if (!failed.has(page.word) && (!next || page.step < next.step)) next = page;
    }
    if (!next) return;
    await waitForTurn(cancelled);
    if (cancelled()) return;
    await getSynonymPage(next.word, vietnamese).catch(() => failed.add(next!.word));
  }
}

/**
 * The synonyms of a word on screen or opened, for when its translation has none of its meanings (LYR-561).
 * `wanted` asks Wiktionary for the ones not looked up yet; without it only the kept ones come back
 */
export function useSynonyms(meanings: Meaning[], language: string | undefined, wanted: boolean): MeaningSynonym[] {
  const [version, setVersion] = useState(0);
  useEffect(() => onSynonyms(() => setVersion((v) => v + 1)), []);
  const signature = [language ?? '', ...meanings.map((m) => `${m.partOfSpeech ?? ''}:${m.text}`)].join('\u0001');
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    void fetchSynonyms(meanings, language, () => cancelled);
    return () => {
      cancelled = true;
    };
    // Asked again only for other meanings
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, wanted]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => peekSynonyms(meanings, language), [signature, version]);
}

/** A tapped word's saved meanings and their kept synonyms, to highlight it in a translation */
export function withSynonymsOf(definitions: string[], language: string | undefined): string[] {
  return [...definitions, ...peekSynonyms(definitions.map((text) => ({ text })), language).map((s) => s.text)];
}

/** Looks up a tapped saved word's synonyms when its translation has none of its meanings, and draws again once read */
export function useTappedSynonyms(entry: WordEntry | undefined | null, translation: string | undefined): void {
  const meanings = [...(entry?.contexts ?? []).map((c) => ({ text: c.definition ?? '', partOfSpeech: c.partOfSpeech })), ...(entry?.definitions ?? [])].filter(
    (m) => !!m.text?.trim()
  );
  useSynonyms(meanings, entry?.language, !!translation && meanings.length > 0 && !findMeaningHighlight(translation, meanings.map((m) => m.text)));
}
