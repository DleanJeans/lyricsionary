import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import type { WordEntry } from '../types';
import { findMeaningHighlight } from './definitionHighlight';
import { readsVietnamese } from './meaningsWiktionary';
import { fetchWiktionaryHtml } from './nativeWiktionary';
import { normalizePartOfSpeech, type PartOfSpeech } from './partOfSpeech';
import { PARTS as VIETNAMESE_PARTS } from './vietnameseWiktionaryPage';
import { wiktionaryRequestsWaiting } from './wiktionaryFetch';
import { fetchPageHtml, getFormOfLemmas, getLanguageSection, stripDefinitionHtml } from './wiktionary';

/**
 * The synonyms Wiktionary gives a meaning, which the meaning quiz takes too (LYR-557), e.g. "endless" for
 * "eternal". They're in the meaning's own language: English Wiktionary's for an English meaning, the Vietnamese
 * one's for a Vietnamese one (Learn from, LYR-539). Each meaning is looked up once and kept on the device.
 */

export const MEANING_SYNONYMS_KEY = '@lyricsionary_meaning_synonyms';

/** The most meanings kept, the oldest looked up going first */
const MAX_KEPT = 2000;
/** The most meanings of one answer looked up, e.g. "sinner; wrongdoer" has two */
const MAX_PARTS = 3;
// A meaning this long is an explanation, not a word with synonyms. Vietnamese writes each syllable apart
const MAX_WORDS = 3;
const MAX_SYLLABLES = 4;

// Senses nobody means by the word today, whose synonyms would let wrong answers through, e.g. "awful" for eternal
const OUT_OF_USE = /^\s*\(\s*[^()]*\b(?:dated|archaic|obsolete|rare|slang|historical|vulgar)\b/i;

const unique = (words: string[]) => [...new Set(words)];

const linkedWords = (html: string) =>
  [...html.matchAll(/<a\b[^>]*\btitle="([^"]+)"/gi)]
    .map(([, title]) => stripDefinitionHtml(title).trim())
    // Thesaurus and appendix links, and links to pages not written yet
    .filter((word) => word && !word.includes(':') && !/\((?:page does not exist|trang chưa được viết)\)$/.test(word));

// Each heading starts a part of the page: a part of speech, or one of the lists under it
function headed(section: string): { name: string; html: string }[] {
  return section.split(/(?=<h[3-6]\b)/i).map((html) => ({
    name: stripDefinitionHtml(html.match(/^<h[3-6]\b[^>]*\bid="([^"]+)"/i)?.[1] ?? '').normalize('NFC').replace(/_\d+$/, '').replace(/_/g, ' ').toLowerCase(),
    html,
  }));
}

/**
 * The synonyms under a language's section, from the parts of speech of the type given when the page has it, else
 * from all. They're listed under a sense, or under a "Synonyms" heading of the part of speech.
 */
function synonymsIn(section: string, partOfSpeech: PartOfSpeech | undefined, typeOf: (heading: string) => PartOfSpeech | undefined, listHeading: string): string[] {
  const parts: { type: PartOfSpeech; html: string[] }[] = [];
  for (const { name, html } of headed(section)) {
    const type = typeOf(name);
    if (type) parts.push({ type, html: [html] });
    else if (name === listHeading) parts[parts.length - 1]?.html.push(html);
  }
  const same = parts.filter((p) => p.type === partOfSpeech);
  return unique((same.length ? same : parts).flatMap(({ html: [own, ...lists] }) => [
    // Under a sense: <li>(label) the sense <dl><dd><span class="nyms synonym">Synonyms: …</span></dd></dl></li>
    ...own.split(/(?=<li\b)/i).flatMap((item) => {
      if (OUT_OF_USE.test(stripDefinitionHtml(item.split(/<(?:dl|ul)\b/i)[0]))) return [];
      return [...item.matchAll(/class="[^"]*\bnyms synonym\b[^"]*"([\s\S]*?)(?=<\/dd>|<i>\s*see also|$)/gi)].flatMap((m) => linkedWords(m[1]));
    }),
    ...lists.flatMap((list) => [...list.matchAll(/<li\b[^>]*>([\s\S]*?)(?=<\/li>|<[ou]l\b)/gi)].flatMap((m) => (OUT_OF_USE.test(stripDefinitionHtml(m[1])) ? [] : linkedWords(m[1])))),
  ]));
}

const englishType = (heading: string) => (/^(etymology|pronunciation|synonyms|antonyms|references|anagrams)$/.test(heading) ? undefined : knownType(heading));
const knownType = (heading: string) => {
  const type = normalizePartOfSpeech(heading);
  return type === 'other' ? undefined : type;
};
const vietnameseType = (heading: string) => normalizePartOfSpeech(VIETNAMESE_PARTS.find(([name]) => name.test(heading))?.[1]);

export function parseEnglishMeaningSynonyms(html: string, partOfSpeech?: PartOfSpeech): string[] {
  const section = getLanguageSection(html, 'English');
  return section ? synonymsIn(section, partOfSpeech, englishType, 'synonyms') : [];
}

export function parseVietnameseMeaningSynonyms(html: string, partOfSpeech?: PartOfSpeech): string[] {
  // The page's Vietnamese section, up to the next language's heading
  const section = html.split(/(?=<h2\b)/i).find((s) => /^<h2\b[^>]*\bid="Tiếng_Việt"/i.test(s.normalize('NFC')));
  return section ? synonymsIn(section.normalize('NFC'), partOfSpeech, vietnameseType, 'đồng nghĩa') : [];
}

/** The words or short phrases of an answer to look up, e.g. "to sin; to err (old)" -> sin, err */
export function synonymHeadwords(answer: string, vietnamese: boolean): string[] {
  const max = vietnamese ? MAX_SYLLABLES : MAX_WORDS;
  return unique(
    answer
      .replace(/\([^)]*\)/g, ' ')
      .split(/[,;/]|\sor\s/)
      .map((part) => part.trim().replace(/^(?:to|a|an|the)\s+(?=\S)/i, '').replace(/[.!?…]+$/, '').trim())
      .filter((part) => /^[\p{L}\p{M}' -]+$/u.test(part) && part.split(/\s+/).length <= max)
  ).slice(0, MAX_PARTS);
}

let kept: Promise<Map<string, string[]>> | undefined;
// The same map once read, for peekSynonyms
let loaded: Map<string, string[]> | undefined;
const loadKept = () =>
  (kept ??= AsyncStorage.getItem(MEANING_SYNONYMS_KEY)
    .then((stored) => new Map<string, string[]>(stored ? JSON.parse(stored) : []))
    .catch(() => new Map<string, string[]>())
    .then((map) => (loaded = map)));

const listeners = new Set<() => void>();
let changes = 0;
const notify = () => {
  changes++;
  listeners.forEach((listener) => listener());
};
/** Goes up when the kept synonyms do, for what's worked out from them and kept */
export const synonymsVersion = () => changes;
const keyOf = (word: string, partOfSpeech: PartOfSpeech | undefined, vietnamese: boolean) => [vietnamese ? 'vi' : 'en', partOfSpeech ?? '', word].join('|');

async function lookUp(word: string, partOfSpeech: PartOfSpeech | undefined, vietnamese: boolean): Promise<string[]> {
  if (vietnamese) {
    const html = await fetchWiktionaryHtml('vi', word);
    return html ? parseVietnameseMeaningSynonyms(html, partOfSpeech) : [];
  }
  const html = await fetchPageHtml(word);
  if (!html) return [];
  const own = parseEnglishMeaningSynonyms(html, partOfSpeech);
  if (own.length) return own;
  // An inflected meaning, e.g. "carried", has its synonyms on its base form's page
  const section = getLanguageSection(html, 'English');
  const lemma = section && getFormOfLemmas(section).find((l) => l !== word);
  const base = lemma ? await fetchPageHtml(lemma) : null;
  return base ? parseEnglishMeaningSynonyms(base, partOfSpeech) : [];
}

/**
 * The synonyms of a meaning of a word in `language`, without the answer's own words; [] when there are none or
 * Wiktionary can't be reached, in which case it's asked again next time
 */
export async function getMeaningSynonyms(answer: string, partOfSpeech: PartOfSpeech | undefined, language: string | undefined): Promise<string[]> {
  const vietnamese = readsVietnamese(language);
  const map = await loadKept();
  const found: string[] = [];
  // One at a time, since Wikimedia turns away bursts of requests
  for (const word of synonymHeadwords(answer, vietnamese)) {
    const key = keyOf(word, partOfSpeech, vietnamese);
    let synonyms = map.get(key);
    if (!synonyms) {
      try {
        synonyms = await lookUp(word, partOfSpeech, vietnamese);
      } catch (error) {
        console.warn(`Synonym lookup failed for "${word}":`, error);
        continue;
      }
      map.set(key, synonyms);
      for (const oldest of [...map.keys()].slice(0, Math.max(0, map.size - MAX_KEPT))) map.delete(oldest);
      void AsyncStorage.setItem(MEANING_SYNONYMS_KEY, JSON.stringify([...map])).catch(() => {});
      notify();
    }
    found.push(...synonyms.filter((s) => s.toLowerCase() !== word.toLowerCase()));
  }
  return unique(found);
}

/** A meaning to find in a translation, as saved or as Wiktionary lists it */
export interface Meaning {
  text: string;
  partOfSpeech?: string;
}

/** A word's meanings looked up for synonyms at most, its first ones */
const MAX_MEANINGS = 5;
// The synonyms of "to", "it" or "so" would be found in almost any translation, mostly meaning something else
const FUNCTION_TYPES = new Set<PartOfSpeech>(['pronoun', 'preposition', 'conjunction', 'determiner', 'particle', 'numeral', 'interjection']);
const FUNCTION_WORDS = new Set('a an the to of in on at up out off for with by from as is be am are was do so no not or and but if it he she we you they i me my this that there here just too very'.split(' '));

function lookedUp(meanings: Meaning[]): { text: string; type: PartOfSpeech | undefined }[] {
  return meanings
    .map(({ text, partOfSpeech }) => ({ text: text.trim(), type: normalizePartOfSpeech(partOfSpeech) }))
    .filter(({ text, type }) => !(type && FUNCTION_TYPES.has(type)) && !FUNCTION_WORDS.has(text.toLowerCase().replace(/^to\s+/, '')))
    .slice(0, MAX_MEANINGS);
}

/**
 * The synonyms already looked up for a word's meanings, as meanings of the same types (a verb's with "to", so its
 * forms are found too). It asks Wiktionary nothing, for lists and lines that show many words at once
 */
export function peekSynonyms(meanings: Meaning[], language: string | undefined): { text: string; partOfSpeech: string }[] {
  if (!loaded) {
    // Read once, however many words ask meanwhile
    if (!kept) void loadKept().then(notify);
    return [];
  }
  const vietnamese = readsVietnamese(language);
  return lookedUp(meanings).flatMap(({ text, type }) =>
    synonymHeadwords(text, vietnamese).flatMap((word) =>
      (loaded!.get(keyOf(word, type, vietnamese)) ?? [])
        .filter((s) => s.length > 2 && !FUNCTION_WORDS.has(s.toLowerCase()) && s.toLowerCase() !== word.toLowerCase())
        .map((s) => ({ text: type === 'verb' && !vietnamese ? `to ${s}` : s, partOfSpeech: type ?? '' }))
    )
  );
}

/** Looks up the synonyms of an opened word's meanings, one at a time and after anything already waiting for Wiktionary */
export async function fetchSynonyms(meanings: Meaning[], language: string | undefined, cancelled: () => boolean = () => false): Promise<void> {
  for (const { text, type } of lookedUp(meanings)) {
    while (wiktionaryRequestsWaiting() > 0 && !cancelled()) await new Promise((resolve) => setTimeout(resolve, 500));
    if (cancelled()) return;
    await getMeaningSynonyms(text, type, language);
  }
}

/**
 * The synonyms of a word on screen or opened, for when its translation has none of its meanings (LYR-561).
 * `wanted` asks Wiktionary for the ones not looked up yet; without it only the kept ones come back
 */
export function useSynonyms(meanings: Meaning[], language: string | undefined, wanted: boolean): { text: string; partOfSpeech: string }[] {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, []);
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

/** Forgets what was read from storage, between tests */
export function resetMeaningSynonymsForTests(): void {
  kept = undefined;
  loaded = undefined;
}
