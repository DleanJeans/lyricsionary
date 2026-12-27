import AsyncStorage from '@react-native-async-storage/async-storage';
import { readsVietnamese } from './meaningsWiktionary';
import { fetchWiktionaryHtml } from './nativeWiktionary';
import { normalizePartOfSpeech, type PartOfSpeech } from './partOfSpeech';
import { PARTS as VIETNAMESE_PARTS } from './vietnameseWiktionaryPage';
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
const loadKept = () =>
  (kept ??= AsyncStorage.getItem(MEANING_SYNONYMS_KEY)
    .then((stored) => new Map<string, string[]>(stored ? JSON.parse(stored) : []))
    .catch(() => new Map<string, string[]>()));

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
    const key = [vietnamese ? 'vi' : 'en', partOfSpeech ?? '', word].join('|');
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
    }
    found.push(...synonyms.filter((s) => s.toLowerCase() !== word.toLowerCase()));
  }
  return unique(found);
}

/** Forgets what was read from storage, between tests */
export function resetMeaningSynonymsForTests(): void {
  kept = undefined;
}
