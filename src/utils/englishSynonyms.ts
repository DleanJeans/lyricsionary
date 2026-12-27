import { fetchPageHtml, getLanguageSection, type WiktionaryDefinition } from './wiktionary';

/** How many meanings of a word get their synonyms looked up, and how many synonyms each adds */
const MAX_GLOSSES = 5;
const MAX_SYNONYMS = 6;
/** Most synonyms added to one word's suggestions, so a word with many meanings doesn't get a wall of them */
const MAX_ADDED = 12;

/** The one English word a meaning is, e.g. "humiliate" for "to humiliate"; undefined for a phrase */
export function synonymHeadword(text: string): string | undefined {
  const word = text.trim().replace(/^to\s+/i, '');
  return /^[a-z][a-z'-]*$/i.test(word) ? word : undefined;
}

const decode = (text: string) =>
  text.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/**
 * The synonyms of the first sense that lists any in the English section of a rendered Wiktionary page
 * (the parse API's HTML), from the part of speech given when it has some, e.g. debase, demean, disgrace,
 * mortify, shame for "humiliate". Thesaurus links are left out.
 */
export function parseEnglishSynonyms(html: string, partOfSpeech?: string): string[] {
  const section = getLanguageSection(html, 'English');
  if (!section) return [];
  // Each part of speech starts at a level 3 to 5 heading, e.g. '<h3 id="Verb">' or '<h4 id="Noun_2">'
  const parts = section.split(/<div\b[^>]*class="[^"]*\bmw-heading[345]\b[^"]*"[^>]*>/i).map((part) => ({
    type: part.match(/<h[345]\b[^>]*\bid="([^"]+)"/i)?.[1].replace(/_\d+$/, '').replace(/_/g, ' ').toLowerCase(),
    html: part
  }));
  const wanted = partOfSpeech?.trim().toLowerCase();
  const ordered = wanted ? [...parts.filter((p) => p.type === wanted), ...parts.filter((p) => p.type !== wanted)] : parts;
  for (const { html: part } of ordered) {
    const start = part.search(/<span\b[^>]*class="[^"]*\bnyms synonym\b[^"]*"/i);
    if (start < 0) continue;
    // The block ends at its line's end, or at the "see also" before a Thesaurus link
    const rest = part.slice(start);
    const end = rest.search(/<\/dd>|<i>\s*see also/i);
    const block = end < 0 ? rest : rest.slice(0, end);
    const words: string[] = [];
    for (const [, title] of block.matchAll(/<a\b[^>]*\btitle="([^"]+)"/gi)) {
      const word = decode(title).trim();
      if (!word || word.includes(':') || words.includes(word)) continue;
      words.push(word);
    }
    if (words.length > 0) return words.slice(0, MAX_SYNONYMS);
  }
  return [];
}

const synonymRequests = new Map<string, Promise<string[]>>();

/** The synonyms English Wiktionary gives a word, [] when it has none or can't be reached */
export function getEnglishSynonyms(word: string, partOfSpeech?: string): Promise<string[]> {
  const key = `${word}|${partOfSpeech ?? ''}`;
  let request = synonymRequests.get(key);
  if (!request) {
    request = fetchPageHtml(word)
      .then((html) => (html ? parseEnglishSynonyms(html, partOfSpeech) : []))
      .catch(() => {
        synonymRequests.delete(key);
        return [];
      });
    synonymRequests.set(key, request);
  }
  return request;
}

/**
 * The word's meaning suggestions with each one-word meaning's English synonyms right after it, e.g.
 * humiliate, debase, demean... A synonym already suggested, or the word itself, is not added again.
 */
export function withSynonyms(
  definitions: WiktionaryDefinition[],
  synonyms: Map<string, string[]>,
  word?: string
): WiktionaryDefinition[] {
  const seen = new Set(definitions.map((d) => d.text.trim().replace(/^to\s+/i, '').toLowerCase()));
  if (word) seen.add(word.trim().toLowerCase());
  const result: WiktionaryDefinition[] = [];
  let added = 0;
  for (const definition of definitions) {
    result.push(definition);
    const headword = synonymHeadword(definition.text);
    if (!headword) continue;
    for (const synonym of synonyms.get(synonymKey(headword, definition.partOfSpeech)) ?? []) {
      if (added >= MAX_ADDED) break;
      if (seen.has(synonym.toLowerCase())) continue;
      added++;
      seen.add(synonym.toLowerCase());
      const verb = definition.partOfSpeech.toLowerCase() === 'verb' && /^to\s/i.test(definition.text.trim());
      result.push({ partOfSpeech: definition.partOfSpeech, text: verb ? `to ${synonym}` : synonym, synonymOf: headword });
    }
  }
  return result;
}

export const synonymKey = (headword: string, partOfSpeech: string) => `${headword.toLowerCase()}|${partOfSpeech.toLowerCase()}`;

/** Looks up the synonyms of the first few one-word meanings, keyed by synonymKey */
export async function getSynonymsFor(definitions: WiktionaryDefinition[]): Promise<Map<string, string[]>> {
  const wanted = new Map<string, { headword: string; partOfSpeech: string }>();
  for (const { text, partOfSpeech } of definitions) {
    const headword = synonymHeadword(text);
    if (!headword) continue;
    const key = synonymKey(headword, partOfSpeech);
    if (!wanted.has(key)) wanted.set(key, { headword, partOfSpeech });
    if (wanted.size >= MAX_GLOSSES) break;
  }
  const found = new Map<string, string[]>();
  // One at a time, since Wikimedia turns away bursts of requests
  for (const [key, { headword, partOfSpeech }] of wanted) {
    const synonyms = await getEnglishSynonyms(headword, partOfSpeech);
    if (synonyms.length > 0) found.set(key, synonyms);
  }
  return found;
}
