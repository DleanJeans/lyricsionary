import { toGerund } from './definitionHighlight';
import { normalizePartOfSpeech, type PartOfSpeech } from './partOfSpeech';
import { isGivenNameDefinition, nameMeaning } from './givenName';
import { isLanguage } from '../languages';
import { chineseTraditionalSpellings, getChineseSeeTarget, isChineseLanguage, parseChineseSeeTarget } from '../languages/chinese';
import { FRENCH_SILENT_ENDINGS } from '../languages/french';
import { findGermanParticipleLemma, getParticipleIpa, getStemIpa } from '../languages/german/ipa';
import { germanEszettForms } from '../languages/german/spelling';
import { italianAccentedSpellings, isItalianYouPresent } from '../languages/italian';
import { isPortugueseLanguage, parseRegionalIpa, type RegionalIpa } from '../languages/portuguese';
import { languageKey } from '../constants/languages';
import { wiktionaryFetch } from './wiktionaryFetch';
import { fetchWiktionaryHtml, getNativeWiktionaryBaseForm, getNativeWiktionaryIpa } from './nativeWiktionary';
import { meaningsKey, readsVietnamese, splitMeaningsKey, vietnameseSections } from './meaningsWiktionary';
import { parseVietnamesePage } from './vietnameseWiktionaryPage';
import { fullFormsFor, isFrenchPhrase } from './phraseEntry';
const API_URL = 'https://en.wiktionary.org/w/api.php?action=query&format=json&formatversion=2&origin=*&titles=';

// One request per word for the whole session; failed requests are retried next time
const entryChecks = new Map<string, Promise<boolean | null>>();
const entryResults = new Map<string, boolean>();

/** The result of a finished check, so callers can render it without waiting a frame */
export function getCachedWiktionaryEntry(word: string): boolean | undefined {
  return entryResults.get(word);
}

/** Whether the API response says the page is missing ("Wiktionary does not yet have an entry for ...") */
export function isMissingPage(response: unknown): boolean {
  const page = (response as { query?: { pages?: { missing?: boolean; invalid?: boolean }[] } })?.query?.pages?.[0];
  return !!page && (!!page.missing || !!page.invalid);
}

/**
 * Check whether Wiktionary has a page for the word (titles are case-sensitive, so "liebe" and
 * "Liebe" are different pages). Resolves null when the check fails, e.g. offline.
 */
export function hasWiktionaryEntry(word: string): Promise<boolean | null> {
  const cached = entryChecks.get(word);
  if (cached) return cached;

  const check = wiktionaryFetch(API_URL + encodeURIComponent(word))
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((json) => {
      const exists = !isMissingPage(json);
      entryResults.set(word, exists);
      return exists;
    })
    .catch((error) => {
      console.warn(`Wiktionary entry check failed for "${word}":`, error);
      entryChecks.delete(word);
      return null;
    });
  entryChecks.set(word, check);
  return check;
}

/** Whether a capitalized word has no page as written but one in lowercase, e.g. Vas-y; false when offline */
export async function isLowercaseOnlyOnWiktionary(word: string): Promise<boolean> {
  const lower = word.toLowerCase();
  return lower !== word && (await hasWiktionaryEntry(word)) === false && (await hasWiktionaryEntry(lower)) === true;
}

/** What Wiktionary has for a word: any page at all, and an entry in the language as a word, not a name */
export interface WiktionaryWordCheck {
  page: boolean;
  word: boolean;
}

// Parts of speech whose category marks a real entry, e.g. "French nouns", "French verb forms"
const WORD_CATEGORY = /(nouns|verbs|adjectives|adverbs|pronouns|prepositions|conjunctions|interjections|determiners|articles|numerals|particles|contractions|forms|participles|phrases)$/;
const NAME_CATEGORY = /proper noun|given name|surname|place name/;

// The only categories the check asks for (the API takes up to 50). Asking for all of a page's categories,
// in every language it has, took up to a dozen requests one after another for common words (LYR-606)
const CHECKED_CATEGORIES = ['lemmas', 'non-lemma forms',
  ...['nouns', 'verbs', 'adjectives', 'adverbs', 'pronouns', 'prepositions', 'conjunctions', 'interjections', 'determiners',
    'articles', 'numerals', 'particles', 'contractions', 'phrases', 'participles'],
  ...['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'preposition', 'determiner', 'article', 'numeral', 'particle',
    'interjection', 'phrasal verb', 'participle', 'past participle', 'plural'].map((part) => `${part} forms`),
  'prepositional phrases', 'adverbial phrases', 'phrasal verbs', 'past participles', 'present participles',
  'comparative adjectives', 'superlative adjectives', 'comparative adverbs', 'superlative adverbs',
  'prepositional pronouns', 'modal verbs', 'auxiliary verbs',
];

/**
 * Whether a page's categories in a language make it a word there: a lemma or a form whose part of speech
 * isn't a name, so "Paris" (proper noun) and an English word with no French section don't count
 */
export function isWiktionaryWord(categories: string[], language: string): boolean {
  const prefix = `Category:${getWiktionaryLanguage(language)} `;
  const own = categories.filter((c) => c.startsWith(prefix)).map((c) => c.slice(prefix.length));
  if (!own.includes('lemmas') && !own.includes('non-lemma forms')) return false;
  return own.some((c) => WORD_CATEGORY.test(c) && !NAME_CATEGORY.test(c) && !c.startsWith('terms '));
}

const wordChecks = new Map<string, WiktionaryWordCheck>();
const WORD_CHECK_URL = 'https://en.wiktionary.org/w/api.php?action=query&format=json&formatversion=2&origin=*'
  + '&prop=categories&cllimit=max&clshow=!hidden';

/**
 * Looks words up on Wiktionary in one go (50 to a request), remembered for the session. Resolves null when
 * the lookup fails, e.g. offline.
 */
export async function checkWiktionaryWords(words: string[], language: string): Promise<Map<string, WiktionaryWordCheck> | null> {
  const key = (word: string) => `${language.toLowerCase()}\u0000${word}`;
  const todo = [...new Set(words)].filter((w) => !wordChecks.has(key(w)));
  try {
    for (let i = 0; i < todo.length; i += 50) {
      const batch = todo.slice(i, i + 50);
      const categories = new Map<string, string[] | null>();
      const normalized = new Map<string, string>();
      let next: Record<string, string> = {};
      const prefix = `Category:${getWiktionaryLanguage(language)} `;
      const clcategories = CHECKED_CATEGORIES.map((c) => prefix + c).join('|');
      for (let request = 0; request < 30; request++) {
        const query = new URLSearchParams({ titles: batch.join('|'), clcategories, ...next }).toString();
        const res = await wiktionaryFetch(`${WORD_CHECK_URL}&${query}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json() as {
          continue?: Record<string, string>;
          query?: { normalized?: { from: string; to: string }[]; pages?: { title: string; missing?: boolean; invalid?: boolean; categories?: { title: string }[] }[] };
        };
        for (const n of json.query?.normalized ?? []) normalized.set(n.from, n.to);
        for (const page of json.query?.pages ?? []) {
          if (page.missing || page.invalid) categories.set(page.title, null);
          else categories.set(page.title, [...(categories.get(page.title) ?? []), ...(page.categories ?? []).map((c) => c.title)]);
        }
        if (!json.continue) break;
        next = json.continue;
      }
      for (const word of batch) {
        const found = categories.get(normalized.get(word) ?? word);
        wordChecks.set(key(word), { page: found != null, word: !!found && isWiktionaryWord(found, language) });
      }
    }
  } catch (error) {
    console.warn('Wiktionary word check failed:', error);
    return null;
  }
  return new Map(words.map((w) => [w, wordChecks.get(key(w))!]));
}

// Languages Wiktionary files under another name
const WIKTIONARY_LANGUAGES: Record<string, string> = {
  serbian: 'Serbo-Croatian',
  croatian: 'Serbo-Croatian',
  bosnian: 'Serbo-Croatian',
  norwegian: 'Norwegian Bokmål',
  // Cantonese and Mandarin words are in the Chinese section too
  cantonese: 'Chinese',
  mandarin: 'Chinese',
};

/** The name of a language's section on Wiktionary, e.g. "Serbo-Croatian" for Croatian */
export function getWiktionaryLanguage(language: string): string {
  return WIKTIONARY_LANGUAGES[language.trim().toLowerCase()] ?? language;
}

// The few pages English Wiktionary splits into subpages by language name, A–L and M–Z, because they
// grew too big. Checked 2026-12-19: only "a" and "i" (e.g. a/languages_A_to_L); every other letter,
// "e" and the capitals "A" and "I" included, is one ordinary page, where a subpage link finds nothing
const SPLIT_PAGES = new Set(['a', 'i']);

/** The page path for a word on Wiktionary, e.g. "e", or "i/languages_A_to_L" for Italian "i" */
export function wiktionaryPagePath(word: string, language: string): string {
  if (!SPLIT_PAGES.has(word)) return encodeURIComponent(word);
  const first = getWiktionaryLanguage(language).trim().charAt(0).toUpperCase();
  return `${encodeURIComponent(word)}/languages_${first >= 'A' && first <= 'L' ? 'A_to_L' : 'M_to_Z'}`;
}

/** Every page path a word can have on Wiktionary: its own page, or both halves of a split one */
export function wiktionaryPagePaths(word: string): string[] {
  const page = encodeURIComponent(word);
  return SPLIT_PAGES.has(word) ? [`${page}/languages_A_to_L`, `${page}/languages_M_to_Z`] : [page];
}

const DEFINITION_API_URL = 'https://en.wiktionary.org/api/rest_v1/page/definition/';
/**
 * Goes up whenever the way suggestions are read from Wiktionary changes, so meanings saved by an older
 * version (Learn's preloaded words) are looked up again, e.g. halt's "often untranslatable" in place of
 * just, simply, indeed and well
 */
export const WIKTIONARY_SUGGESTIONS_VERSION = 14;
// Room for every sense of a verb like reichen (reach, pass, hand, serve, suffice, ...) next to its other etymologies'
const MAX_DEFINITIONS = 12;
const MAX_LEMMA_SUGGESTIONS = 4;
// Base forms to look up for an inflected word, e.g. both verbs a participle could come from
const MAX_LEMMAS = 2;
// Forms of forms, e.g. the feminine vidée of the participle vidé of vider
const MAX_LEMMA_DEPTH = 2;
// Older stages of a language, nearest first, whose meanings stand in for a word the language gives none for,
// e.g. teste's "head" in Middle French and Old French
const OLDER_LANGUAGES: Record<string, string[]> = { French: ['Middle French', 'Old French'] };
// Longer phrases read as explanations rather than translations to write next to the word
const MAX_GLOSS_WORDS = 4;

export interface WiktionaryDefinition {
  partOfSpeech: string;
  text: string;
  /** What Wiktionary says when the text isn't it: a given name's meaning is the name, this describes it */
  description?: string;
  /** Set on an English synonym of another suggestion, e.g. "humiliate" on "debase" */
  synonymOf?: string;
}

interface DefinitionSection {
  partOfSpeech?: string;
  language?: string;
  definitions?: { definition?: string }[];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

// Wiktionary's requests to editors where a sense has no meaning yet, e.g. teste's 'This term needs a translation
// to English. Please help out and add a translation, then remove the text {{rfdef}}.'
const PLACEHOLDER = /\bplease (?:help(?: out)? (?:and|to)? ?add|add (?:it|one|a (?:translation|definition)))\b|\bthis (?:term|word|entry) needs an? (?:english )?(?:translation|definition)\b|\{\{\s*(?:rfdef|rfgloss|rftrans)\b/i;

/** Whether a definition only asks for a meaning to be added */
export function isPlaceholderDefinition(html: string): boolean {
  return PLACEHOLDER.test(stripDefinitionHtml(html));
}

/** Plain text of a definition's HTML, without nested sub-sense lists or example blocks */
export function stripDefinitionHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    // Template styles, e.g. fragen's '.mw-parser-output .object-usage-tag{font-style:italic}'
    .replace(/<(\w+)\b[^>]*\btemplatestyles\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    // Sub-sense lists can be left unclosed, e.g. immer's 'always\n<ol><li>at all times without exception'
    .replace(/<(ul|ol|dl)\b[\s\S]*?(?:<\/\1>|$)/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (match, entity: string) => {
      if (entity[0] === '#') {
        const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
        return Number.isNaN(code) ? match : String.fromCodePoint(code);
      }
      return ENTITIES[entity.toLowerCase()] ?? match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The English gloss of a form-of definition, e.g. "feelings" from 'nominative plural of Gefühl
 * “feelings”' or "me" from 'accusative of ich: me', which is what the word means in the lyrics.
 * Undefined for ordinary definitions.
 */
export function getFormOfGloss(html: string): string | undefined {
  if (!isFormOf(html)) return undefined;
  const glossSpan = /<span\b[^>]*class="[^"]*\bmention-gloss\b(?!-)[^"]*"[^>]*>([\s\S]*?)<\/span>/gi;
  const spans = [...html.matchAll(glossSpan)];
  // A contraction of several words, e.g. ao from a ("to") + o ("the"), means all of them: "to the"
  const joined = spans.length > 1 && spans.every((m, i) => i === 0 || html.slice(spans[i - 1].index! + spans[i - 1][0].length, m.index!).includes('+'))
    ? spans.map((m) => stripDefinitionHtml(m[1])).join(' ')
    : undefined;
  const span = spans[0];
  const gloss = joined ?? (span
    ? stripDefinitionHtml(span[1])
    : (stripDefinitionHtml(html).match(/\bof\s+[^\s“”"][^“”"]*?\s[“"]([^“”"]+)[”"]\s*$/)?.[1] ?? getTextAfterFormOf(html)));
  return gloss?.trim() || undefined;
}

/**
 * Plain text after the form-of span, e.g. "me" in 'accusative of ich: me' or "better" in
 * 'comparative degree of bon ("better")'; not a nested list of forms
 */
function getTextAfterFormOf(html: string): string | undefined {
  const start = html.search(/<span\b[^>]*class="[^"]*\bform-of-definition\b(?!-)/i);
  if (start < 0) return undefined;
  const after = html.slice(getSpanEnd(html, start));
  if (/<(?:ol|ul|li)\b/i.test(after)) return undefined;
  let text = stripDefinitionHtml(after).replace(/^[\s:;,.]+|[\s.]+$/g, '');
  // A bare parenthetical like "(only in subordinate clauses)" is a usage note, not a meaning; only a quoted one is
  if (/^\([^()]*\)$/.test(text) && !/["“”]/.test(text)) return undefined;
  // Likewise a usage note after the gloss, e.g. 'me (only in poetry)'
  text = text.replace(/\s*\((?:only|chiefly|mostly|usually|especially|rare|dated|archaic|obsolete|colloquial|informal|literary|poetic|dialectal|regional|used|in)\b[^()]*\)\s*$/i, '');
  return unquote(text.replace(/^\(([^()]*)\)$/, '$1').trim()) || undefined;
}

/** A gloss without the quotes around it, e.g. better from '"better"' or '“better”' */
function unquote(text: string): string {
  return text.replace(/^(["“‘'])([^"“”‘’']*)(["”’'])$/, '$2').trim();
}

/** Index just past the closing tag of the span that opens at start */
function getSpanEnd(html: string, start: number): number {
  const spanTags = /<(\/?)span\b[^>]*>/gi;
  spanTags.lastIndex = start;
  let depth = 0;
  for (let tag = spanTags.exec(html); tag; tag = spanTags.exec(html)) {
    depth += tag[1] ? -1 : 1;
    if (depth === 0) return spanTags.lastIndex;
  }
  return html.length;
}

function isFormOf(html: string): boolean {
  return /class="[^"]*\bform-of-definition\b/i.test(html);
}

// Words a form-of definition's name ends with, e.g. "zu-infinitive" or "past participle"
const FORM_OF_NAME =
  /(?:infinitive|participle|gerund|supine|inflection|form|plural|singular|tense|imperative|subjunctive|indicative|nominative|accusative|dative|genitive|comparative|superlative|diminutive|spelling)$/i;

/**
 * The base form of a definition that is only a form-of line written without Wiktionary's form-of
 * markup, e.g. umdrehen in "zu-infinitive of umdrehen" for umzudrehen. Not "a form of government".
 */
export function getPlainFormOfLemma(html: string): string | undefined {
  const match = stripDefinitionHtml(html).match(/^([\p{L}-]+(?:\s+[\p{L}-]+){0,4})\s+of\s+([\p{L}'’-]+)\.?$/u);
  if (!match || /^(?:a|an|the|any|some|one)\s/i.test(match[1]) || !FORM_OF_NAME.test(match[1])) return undefined;
  const title = html.match(/<a\b[^>]*\btitle="([^"]+)"[^>]*>[\s\S]*?<\/a>\s*(?:<\/[^>]+>\s*)*\.?\s*$/i)?.[1];
  return (title && stripDefinitionHtml(title)) || match[2];
}

/**
 * A definition without the example quotation Wiktionary can put after it, e.g. liberty's
 * 'liberty, freedom. 1688, Guy Miège, The Great French Dictionary. "Qu'y a-t-il de plus doux ..."'
 */
export function removeQuotations(html: string): string {
  return html
    // Citation blocks, by their markup
    .replace(/<(div|dl|ul|ol|span|table)\b[^>]*class="[^"]*\b(?:citation-whole|cited-source|h-quotation|e-quotation|quotation|HQToggle)\b[^"]*"[^>]*>[\s\S]*$/i, '')
    // Or a citation that starts with the year, right after the definition's full stop
    .replace(/(\.)\s*(?:<[^>]+>\s*)*(?:1\d{3}|20\d{2})\b[\s\S]*$/, '$1');
}

const ANNOTATION_SPAN =
  /<span\b[^>]*class="(?:[^"]*\s)?(?:mention-gloss[\w-]*|gloss-[\w-]+|qualifier[\w-]*|ib-[\w-]+|ann-pos|usage-label-sense|use-with-mention)(?:\s[^"]*)?"[^>]*>/i;

/**
 * Remove gloss and qualifier spans, e.g. the "(he who rents, lets)" of 'landlord (he who rents, lets)',
 * along with any links nested inside them
 */
function removeAnnotationSpans(html: string): string {
  let result = html;
  for (let match = ANNOTATION_SPAN.exec(result); match; match = ANNOTATION_SPAN.exec(result)) {
    result = result.slice(0, match.index) + result.slice(getSpanEnd(result, match.index));
  }
  return result;
}

/**
 * Short translations in a definition, e.g. "always" from 'always (at all times, without exception)'
 * or "very often", "all the time" and "constantly" from 'very often; all the time; constantly'.
 * Bracketed glosses, qualifiers and parentheticals are dropped, and long explanations are skipped.
 */
export function getShortGlosses(html: string): string[] {
  // 'translated with to feel like, to be in the mood for' is prose around the translations, which are
  // only the linked words ("feel like", "in the mood")
  if (/<span\b[^>]*\buse-with-mention\b[^>]*>\s*translated with\b/i.test(html)) return getLinkedGlosses(html);
  // Linked words are marked, so only they are kept when there are any
  let text = protectLinkedSeparators(
    stripDefinitionHtml(removeAnnotationSpans(html).replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, `${LINK_START}$1${LINK_END}`)),
  );
  let previous: string;
  do {
    previous = text;
    // Usage notes too, e.g. fragen's "to ask [with accusative ‘someone’ and accusative ‘something’]"
    text = text.replace(/\s*\([^()]*\)|\s*\[[^[\]]*\]/g, '');
  } while (text !== previous);
  if (!text.includes(LINK_START)) return splitShortGlosses(text).map(restoreLinkedSeparators);
  // Only the linked (blue) words, and the words between two of them, e.g. "belong" from 'to belong to',
  // "property" from 'be the property of', "ought to be" from 'ought to be'; a part with no link, like
  // gehören's unlinked 'to belong to', is left out
  return splitShortGlosses(text.split(';').map(linkedPartsOf).filter(Boolean).join(';')).map(restoreLinkedSeparators);
}

// Commas, semicolons and slashes inside one link, e.g. 'Jesus, Mary and Joseph', belong to that link's
// words, so they're hidden while the definition is split into its meanings
const LINKED_SEPARATORS: Record<string, string> = { ',': '\u0003', ';': '\u0004', '/': '\u0005' };
const HIDDEN_SEPARATORS: Record<string, string> = { '\u0003': ',', '\u0004': ';', '\u0005': '/' };

function protectLinkedSeparators(text: string): string {
  return text.replace(/\u0001[^\u0001\u0002]*\u0002/g, (link) => link.replace(/[,;/]/g, (c) => LINKED_SEPARATORS[c]));
}

function restoreLinkedSeparators(gloss: string): string {
  return gloss.replace(/[\u0003-\u0005]/g, (c) => HIDDEN_SEPARATORS[c]);
}

// What a verb is done to, e.g. verlügen's 'to lie about someone or something': it doesn't make the meaning an
// explanation. Only unlinked words match, as linked ones have marks around them.
const UNLINKED_OBJECT = /(?:\s+(?:(?:about|at|of|to|with|on|upon|for|from|against|into|over|in|by|after)\s+)?(?:someone|somebody|something)(?:\s+or\s+(?:someone|somebody|something))?)+\.?$/i;

/** The linked words of each part of a ;-separated segment, joined by commas; empty for a long explanation */
function linkedPartsOf(segment: string): string {
  const parts = segment.split(GLOSS_SEPARATOR);
  // A long explanation with links in it, e.g. 'used to emphasize another adverb of time', isn't a meaning
  if (!parts.every((part) => isShortGloss(part.trim().replace(UNLINKED_OBJECT, '').replace(LINK_MARKS, '')))) return '';
  return parts
    .map((part) => {
      const start = part.indexOf(LINK_START);
      if (start < 0) return '';
      // A closing quote goes with the last link, e.g. 'be "it"'. A link whose end was cut off, e.g. by a
      // dropped parenthetical, runs to the end of the part.
      const lastEnd = part.lastIndexOf(LINK_END);
      const end = lastEnd > start ? lastEnd + (part.slice(lastEnd).match(/^\u0002["”’']*/)?.[0].length ?? 1) : part.length;
      return part.slice(start, end).replace(LINK_MARKS, '');
    })
    .filter((part) => part.trim())
    .join(',');
}

// Marks around a definition's linked words while its text is read
const LINK_START = '\u0001';
const LINK_END = '\u0002';
const LINK_MARKS = /[\u0001\u0002]/g;

/** The linked words of each comma-separated part, e.g. "feel like" and "in the mood" for 'to feel like, to be in the mood for' */
function getLinkedGlosses(html: string): string[] {
  const body = removeAnnotationSpans(html)
    // The usage note that follows, e.g. '[with dative ‘someone’ and adjective ‘in some way’]'
    .replace(/<span\b[^>]*>\[[\s\S]*$/i, '')
    .replace(/<\/?(?:style|link)\b[^>]*>/gi, '');
  return body
    .split(/,(?![^<]*>)/)
    .map((part) => [...part.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => stripDefinitionHtml(m[1])).join(' '))
    .filter((gloss) => gloss && gloss.split(/\s+/).length <= MAX_GLOSS_WORDS);
}

// "leg of a person" says what kind of leg, it isn't another word for it: "of" plus a generic owner
const GENERIC_OWNER_TAIL = /\s+of\s+(?:a|an|the|any)?\s*(?:person|people|human|humans|man|woman|animal|animals|someone|somebody|something|one|thing|things|individual)(?:\s+or\s+(?:a|an|the)?\s*(?:person|animal|human|thing))?$/i;

/** "always, ever; very often" -> ["always", "ever", "very often"]; parts of a long explanation are dropped */
// Commas and spaced slashes, e.g. "always, ever" or "tax adviser / tax advisor"
const GLOSS_SEPARATOR = /,|\s+\/\s+/;
const isShortGloss = (part: string) => part.replace(/^to\s+/i, '').split(/\s+/).length <= MAX_GLOSS_WORDS;

function splitShortGlosses(text: string): string[] {
  const isShort = isShortGloss;
  // Semicolons separate synonyms; commas and spaced slashes only do when every part is short
  // ("always, ever", "tax adviser / tax advisor"), otherwise they're part of an explanation
  // ("used to emphasize ..., which itself is stressed")
  return text.split(';').flatMap((segment) => {
    const parts = segment
      .split(GLOSS_SEPARATOR)
      // Each meaning can be quoted on its own, e.g. '"good", "nice"'
      .map((part) => unquote(part.trim().replace(/\.$/, '').replace(GENERIC_OWNER_TAIL, '')))
      .filter(Boolean);
    return parts.every(isShort) ? parts : [];
  });
}

export interface WiktionaryEntry {
  /** Short translations, e.g. "always" */
  glosses: WiktionaryDefinition[];
  /** Full definitions, without form-of ones like "third-person singular present" */
  definitions: WiktionaryDefinition[];
  /** Base forms of an inflected word, e.g. "fragen" for "fragt" */
  lemmas: string[];
  /**
   * Base forms whose form-of definition has no gloss of its own, so their meanings are the meanings,
   * e.g. wissen and weißen for weiß, alongside its adjective "white"
   */
  lemmasWithoutGloss: string[];
  /** Verbs this word is the present participle of, so their meanings are suggested in -ing */
  participleLemmas?: string[];
  /** Base forms this word is a plural of, e.g. Bein for Beinen, so their meanings are suggested as plurals */
  pluralLemmas?: string[];
  /** Verbs this word is a compound of with a pronoun, e.g. amare -> "yourself" for amati or dare -> "me" for dammi, so their meanings get it added */
  pronounLemmas?: Record<string, string>;
  /** Verbs this word is a conjugated form of, with what goes before their meanings, e.g. amare -> "you will" for amerai */
  personLemmas?: Record<string, string>;
  /** Italian verbs this word is the "you" present of, among other forms, e.g. chiamare for chiami: "you call" beside "call" */
  youLemmas?: string[];
}

const PERSON_PRONOUNS: Record<string, string> = { 'first-person singular': 'I', 'second-person singular': 'you', 'first-person plural': 'we', 'second-person plural': 'you' };

/**
 * The verb and what goes before its meanings for a definition like 'second-person singular future of cambiare':
 * "you will" ("you will change"). Third persons have no one pronoun, so only the first and second are done.
 */
export function getPersonForm(html: string): { lemma: string; prefix: string } | undefined {
  const text = stripDefinitionHtml(html).trim();
  const match = text.match(/^((?:first|second|third)-person (?:singular|plural))\s+([\p{L} -]*?)\s*of\s+([\p{L}'’-]+)\b/iu);
  if (!match) return undefined;
  const pronoun = PERSON_PRONOUNS[match[1].toLowerCase()];
  const future = /\bfuture\b/i.test(match[2]);
  if (!pronoun || (!future && match[2].trim() && !/^(?:present|indicative|present indicative)$/i.test(match[2].trim()))) return undefined;
  return { lemma: match[3], prefix: future ? `${pronoun} will` : pronoun };
}

/** "to change" -> "you will change" */
export function addPersonPrefix(gloss: string, prefix: string): string {
  return `${prefix} ${gloss.replace(/^to\s+/i, '')}`;
}

// Italian clitic pronouns a verb can end in, and the English they add to its meanings
const ITALIAN_PRONOUNS: Record<string, string> = { mi: 'me', ti: 'yourself', si: 'oneself', ci: 'us', vi: 'yourselves' };

/**
 * The verb and the pronoun's English of an Italian 'compound of da', the second-person singular imperative form
 * of dare, with mi (“give me”)' or 'compound of the infinitive scoprire with ti' definition, e.g. dare and "me",
 * with the meaning the definition quotes, if any
 */
export function getPronounCompound(html: string): { lemma: string; pronoun: string; gloss?: string } | undefined {
  const text = stripDefinitionHtml(html).trim();
  const match = text.match(/^compound of\s+(.+?),?\s+with\s+([\p{L}]+)(?:\s*\(\s*[“"]([^“”"]+)[”"]\s*\))?\.?$/iu);
  const pronoun = match && ITALIAN_PRONOUNS[match[2].toLowerCase()];
  if (!match || !pronoun) return undefined;
  // The verb is the one the imperative is a form of, otherwise the infinitive, which is the only word
  const lemma = match[1].match(/\bform of\s+([\p{L}'’-]+)$/iu)?.[1] ?? match[1].match(/^(?:the\s+[\p{L}-]+\s+)?([\p{L}'’-]+)$/iu)?.[1];
  return lemma ? { lemma, pronoun, gloss: match[3]?.trim() } : undefined;
}

/** "love" -> "love yourself", "give" -> "give me" */
export function addPronoun(gloss: string, pronoun: string): string {
  return /\s(?:me|us|myself|yourself|oneself|ourselves|yourselves)$/.test(gloss) ? gloss : `${gloss} ${pronoun}`;
}

/** The base form a form-of definition links to, e.g. fragen in 'inflection of <a>fragen</a>:' */
export function getFormOfLemma(html: string): string | undefined {
  const link = html.match(/<span\b[^>]*class="form-of-definition-link"[^>]*>[\s\S]*?<a\b([^>]*)>([\s\S]*?)<\/a>/i);
  if (!link) return undefined;
  const title = link[1].match(/\btitle="([^"]+)"/)?.[1];
  return stripDefinitionHtml(title ?? link[2]) || undefined;
}


// A definition that only says the word is another spelling of a word, e.g. wieviel's "Formerly standard
// spelling of wie viel which was deprecated in the spelling reform of 1996", so that word's meanings are the meanings
const SPELLING_OF_START =
  /^(?:\([^)]*\)\s*|\[[^\]]*\]\s*)?(?:[\p{L}.-]+\s+){0,4}?(?:spelling|orthography|writing|variant|form|romanization)\s+of\s+/iu;

export function getSpellingOfLemma(html: string): string | undefined {
  const text = stripDefinitionHtml(html).trim();
  const start = text.match(SPELLING_OF_START);
  if (!start || /^(?:a|an|the|any|some|one)\s/i.test(start[0]) || !/spelling|orthography|writing|variant|(?:alternative|alt\.?|obsolete|dated|archaic|nonstandard|non-standard|superseded|rare|uncommon|older|former|formerly)\s+(?:standard\s+)?form/i.test(start[0])) return undefined;
  const mention = html.match(/<i\b[^>]*class="[^"]*\bmention\b[^"]*"[^>]*>\s*<a\b[^>]*\btitle="([^"]+)"/i)?.[1];
  const title = getFormOfLemma(html) ?? (mention && stripDefinitionHtml(mention));
  if (title) return title;
  return text.slice(start[0].length).match(/^[\p{L}'’-]+(?:\s[\p{L}'’-]+)*?(?=\s+(?:which|that|who|used|in|from|and)\b|[,.;:(]|$)/u)?.[0];
}

/** The parts of the REST API response for one language, e.g. "German" */
export function parseEntry(response: unknown, language: string): WiktionaryEntry {
  const entry: WiktionaryEntry = { glosses: [], definitions: [], lemmas: [], lemmasWithoutGloss: [] };
  if (!response || typeof response !== 'object') return entry;
  const target = getWiktionaryLanguage(language).toLowerCase();
  const add = (list: WiktionaryDefinition[], partOfSpeech: string, text: string) => {
    if (text && !list.some((d) => d.text === text)) list.push({ partOfSpeech, text });
  };
  for (const sections of Object.values(response as Record<string, DefinitionSection[]>)) {
    if (!Array.isArray(sections)) continue;
    for (const section of sections) {
      if (section.language?.toLowerCase() !== target) continue;
      const partOfSpeech = section.partOfSpeech ?? '';
      for (const { definition: rawDefinition } of section.definitions ?? []) {
        if (!rawDefinition || isPlaceholderDefinition(rawDefinition)) continue;
        const definition = removeQuotations(rawDefinition);
        const person = getPersonForm(definition);
        if (person) {
          if (!entry.lemmas.includes(person.lemma)) entry.lemmas.push(person.lemma);
          if (!entry.lemmasWithoutGloss.includes(person.lemma)) entry.lemmasWithoutGloss.push(person.lemma);
          (entry.personLemmas ??= {})[person.lemma] = person.prefix;
          continue;
        }
        const spellingOf = getSpellingOfLemma(definition);
        if (spellingOf) {
          if (!entry.lemmas.includes(spellingOf)) entry.lemmas.push(spellingOf);
          if (!entry.lemmasWithoutGloss.includes(spellingOf)) entry.lemmasWithoutGloss.push(spellingOf);
          continue;
        }
        if (isFormOf(definition)) {
          const formOfGloss = getFormOfGloss(definition);
          const lemma = getFormOfLemma(definition);
          // A list of meanings becomes one suggestion each, e.g. lieber's "rather, better, by preference"
          if (formOfGloss) {
            const parts = splitShortGlosses(formOfGloss);
            for (const gloss of parts.length > 0 ? parts : [formOfGloss]) add(entry.glosses, partOfSpeech, gloss);
          }
          // Without a gloss, "inflection of fragen" says nothing about the meaning by itself, so its base
          // form's meanings are used; with one, the base form still says what word this is a form of
          if (lemma && !entry.lemmas.includes(lemma)) entry.lemmas.push(lemma);
          if (lemma && !formOfGloss && !entry.lemmasWithoutGloss.includes(lemma)) entry.lemmasWithoutGloss.push(lemma);
          if (lemma && isPresentParticiple(definition)) (entry.participleLemmas ??= []).push(lemma);
          // Italian chiami lists its forms under "inflection of chiamare:", the "you" present among them
          if (lemma && isItalianYouPresent(definition, language)) {
            (entry.youLemmas ??= []).push(lemma);
          }
          if (lemma && !formOfGloss && /\bplural\b/i.test(definition.replace(/<[^>]*>/g, ' ')) && partOfSpeech.toLowerCase() === 'noun') {
            (entry.pluralLemmas ??= []).includes(lemma) || entry.pluralLemmas.push(lemma);
          }
          continue;
        }
        // Italian dammi / amati: the verb's meanings with "me" or "yourself"
        const compound = getPronounCompound(definition);
        if (compound) {
          if (compound.gloss) add(entry.glosses, partOfSpeech, compound.gloss);
          if (!entry.lemmas.includes(compound.lemma)) entry.lemmas.push(compound.lemma);
          if (!entry.lemmasWithoutGloss.includes(compound.lemma)) entry.lemmasWithoutGloss.push(compound.lemma);
          (entry.pronounLemmas ??= {})[compound.lemma] = compound.pronoun;
          continue;
        }
        // "zu-infinitive of umdrehen" says nothing about the meaning, so umdrehen's meanings are used
        const plainLemma = getPlainFormOfLemma(definition);
        if (plainLemma) {
          if (!entry.lemmas.includes(plainLemma)) entry.lemmas.push(plainLemma);
          if (!entry.lemmasWithoutGloss.includes(plainLemma)) entry.lemmasWithoutGloss.push(plainLemma);
          if (isPresentParticiple(definition)) (entry.participleLemmas ??= []).push(plainLemma);
          continue;
        }
        for (const gloss of getShortGlosses(definition)) add(entry.glosses, partOfSpeech, gloss);
        // A heading for the sub-senses that follow, e.g. 'As a copulative verb:', isn't a meaning
        const fullText = stripDefinitionHtml(definition);
        if (!fullText.endsWith(':')) add(entry.definitions, partOfSpeech, fullText);
      }
    }
  }
  return entry;
}

/** Suggestions from one response: short translations when the entry has any, otherwise the full definitions */
export function parseDefinitions(response: unknown, language: string): WiktionaryDefinition[] {
  const { glosses, definitions } = parseEntry(response, language);
  return (glosses.length > 0 ? glosses : definitions).slice(0, MAX_DEFINITIONS);
}

const definitionRequests = new Map<string, Promise<unknown>>();

function fetchDefinitionResponse(title: string, next = false): Promise<unknown> {
  const cached = definitionRequests.get(title);
  if (cached) return cached;

  const request = wiktionaryFetch(DEFINITION_API_URL + encodeURIComponent(title), { next })
    .then((res) => {
      // 404 means there's no page for this title
      if (res.status === 404) return null;
      return res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`));
    })
    .catch((error) => {
      definitionRequests.delete(title);
      throw error;
    });
  definitionRequests.set(title, request);
  return request;
}

/** English plural of a noun gloss, e.g. leg -> legs, party -> parties, "leg of lamb" -> "legs of lamb" */
export function pluralizeGloss(gloss: string): string {
  const m = gloss.match(/^(.+?)((?:\s+(?:of|for|in|on|to|with)\s+.*)?)$/i);
  const head = m ? m[1] : gloss;
  const tail = m ? m[2] : '';
  const words = head.split(/\s+/);
  const w = words[words.length - 1];
  if (!/^[a-z]+$/i.test(w) || /^to$/i.test(words[0]) || /s$/i.test(w) && !/(ss|us|is)$/i.test(w)) return gloss;
  let plural: string;
  if (/(s|x|z|ch|sh)$/i.test(w)) plural = w + 'es';
  else if (/[^aeiou]y$/i.test(w)) plural = w.slice(0, -1) + 'ies';
  else plural = w + 's';
  words[words.length - 1] = plural;
  return words.join(' ') + tail;
}

const isPresentParticiple = (html: string) => /\bpresent participle\b/i.test(stripDefinitionHtml(html));

// Modals have no -ing form, e.g. "can" of pouvant
const NO_GERUND = /^(?:can|could|may|might|must|shall|should|will|would|used)\b/;

/** A verb's meaning in -ing, e.g. "to control" -> "controlling" and "check or examine" -> "checking or examining" */
export function gerundGloss(gloss: string): string {
  const text = gloss.replace(/^to\s+/i, '');
  if (!/^[a-z]/.test(text) || NO_GERUND.test(text)) return gloss;
  // Two verbs sharing what follows, e.g. "check or examine", "cut or chop wood"
  const both = text.match(/^([a-z-]+) or (?:to )?([a-z-]+)(.*)$/);
  if (both) return `${toGerund(both[1])} or ${toGerund(both[2])}${both[3]}`;
  return text.replace(/^[a-z-]+/, toGerund).replace(/([;,]\s*|\sor\s)to ([a-z-]+)/g, (_, gap, verb) => `${gap}${toGerund(verb)}`);
}

function gerundDefinition(d: WiktionaryDefinition): WiktionaryDefinition {
  return d.partOfSpeech.toLowerCase() === 'verb' ? { ...d, text: gerundGloss(d.text) } : d;
}

function pluralizeDefinition(d: WiktionaryDefinition): WiktionaryDefinition {
  return d.partOfSpeech.toLowerCase() === 'noun' ? { ...d, text: pluralizeGloss(d.text) } : d;
}

/**
 * Suggestions for one page title: its short translations plus its base forms' wherever a form-of
 * definition has no meaning of its own (following chains like vidée -> vidé -> vider, each a form of the
 * next), e.g. weiß's adjective "white" and the verbs wissen "to know" and weißen "to whiten". Without
 * any of those, its full definitions.
 */
async function getDefinitionsForTitle(title: string, language: string, depth: number): Promise<WiktionaryDefinition[]> {
  const entry = parseEntry(await fetchDefinitionResponse(title), language);
  // A simplified Chinese word's page only points to its traditional form, e.g. 财 -> 財
  if (depth < MAX_LEMMA_DEPTH && isChineseLanguage(language) && !entry.glosses.length && !entry.definitions.length && !entry.lemmas.length) {
    const target = await getChineseSeeTarget(title, language);
    if (target && target !== title) return getDefinitionsForTitle(target, language, depth + 1);
  }
  const lemmaLists: WiktionaryDefinition[][] = [];
  if (depth < MAX_LEMMA_DEPTH) {
    for (const lemma of entry.lemmasWithoutGloss.filter((l) => l !== title).slice(0, MAX_LEMMAS)) {
      const list = await getDefinitionsForTitle(lemma, language, depth + 1);
      const prefix = entry.personLemmas?.[lemma];
      if (prefix) {
        const verbs = list.filter((d) => d.partOfSpeech.toLowerCase() === 'verb');
        lemmaLists.push((verbs.length > 0 ? verbs : list).map((d) => ({ ...d, text: addPersonPrefix(d.text, prefix) })));
        continue;
      }
      const pronoun = entry.pronounLemmas?.[lemma];
      if (pronoun) {
        // The verb's senses only, e.g. not a noun amare
        const verbs = list.filter((d) => d.partOfSpeech.toLowerCase() === 'verb');
        lemmaLists.push((verbs.length > 0 ? verbs : list).map((d) => ({ ...d, text: addPronoun(d.text, pronoun) })));
        continue;
      }
      if (entry.youLemmas?.includes(lemma)) {
        const verb = list.find((d) => d.partOfSpeech.toLowerCase() === 'verb');
        lemmaLists.push(verb ? [{ ...verb, text: addPersonPrefix(verb.text, 'you') }, ...list] : list);
        continue;
      }
      // Not in English itself, whose meanings describe the verb in sentences
      if (entry.participleLemmas?.includes(lemma) && getWiktionaryLanguage(language) !== 'English') {
        lemmaLists.push(list.map(gerundDefinition));
        continue;
      }
      lemmaLists.push(entry.pluralLemmas?.includes(lemma) ? list.map(pluralizeDefinition) : list);
    }
  }
  // Base forms are secondary to the page's own senses, so they can't crowd them out, e.g. reichen's
  // "suffice" and "be enough" next to the adjective reich's meanings; a base form that is the only source
  // (reicht -> reichen) keeps everything. Room nothing else fills goes back to the base forms, e.g.
  // clocher's "wobble" and "wrong" after cloche's own few meanings
  const limitLemmas = entry.glosses.length > 0 || lemmaLists.filter((list) => list.length > 0).length > 1;
  const sources = [{ list: entry.glosses, limit: Infinity }, ...lemmaLists.map((list) => ({ list, limit: limitLemmas ? MAX_LEMMA_SUGGESTIONS : Infinity }))];
  const suggestions = mergeSuggestions(sources.filter(({ list }) => list.length > 0));
  const own = suggestions.length > 0 ? suggestions : entry.definitions.slice(0, MAX_DEFINITIONS);
  const older = OLDER_LANGUAGES[getWiktionaryLanguage(language)];
  if (own.length > 0 || !older) return own;
  const lists = await Promise.all(older.map((name) => getDefinitionsForTitle(title, name, depth)));
  return mergeSuggestions(lists.filter((list) => list.length > 0).map((list) => ({ list })));
}

/**
 * Up to MAX_DEFINITIONS different suggestions, in order, with each list (an etymology's meanings or a base
 * form's) getting a fair share first so a long one can't push the others out; spare room goes to the longer
 * ones, and only then to those past their limit
 */
function mergeSuggestions(sources: { list: WiktionaryDefinition[]; limit?: number }[]): WiktionaryDefinition[] {
  const share = Math.max(1, Math.floor(MAX_DEFINITIONS / Math.max(1, sources.length)));
  const chosen = sources.map(() => [] as WiktionaryDefinition[]);
  const texts = new Set<string>();
  const take = (max: (limit: number) => number) => sources.forEach(({ list, limit = Infinity }, i) => {
    for (const definition of list) {
      if (texts.size >= MAX_DEFINITIONS || chosen[i].length >= max(limit)) return;
      if (texts.has(definition.text)) continue;
      texts.add(definition.text);
      chosen[i].push(definition);
    }
  });
  take((limit) => Math.min(share, limit));
  take((limit) => limit);
  take(() => Infinity);
  // Each list's meanings stay together and in the page's order
  return sources.flatMap(({ list }, i) => list.filter((d) => chosen[i].includes(d)));
}

// A grammatical form of a word ("inflection of", "plural of", "past participle of"), not another spelling,
// a diminutive or an abbreviation of it
const INFLECTION_OF =
  /\b(?:inflection|plural|singular|participle|tense|past|present|preterite|imperative|subjunctive|indicative|conditional|future|gerund|supine|infinitive|nominative|accusative|dative|genitive|vocative|locative|instrumental|ablative|comparative|superlative|feminine|masculine|neuter|person)\b[^:]*?\bof\b/i;
const NOT_INFLECTION = /\b(?:spelling|orthography|romanization|equivalent|diminutive|augmentative|abbreviation|contraction|compound)\b/i;

/** The word a definition says this one is a grammatical form of, or undefined for any other definition */
function getInflectionLemma(definition: string): string | undefined {
  const person = getPersonForm(definition);
  if (person) return person.lemma;
  const text = stripDefinitionHtml(definition);
  if (NOT_INFLECTION.test(text) || !INFLECTION_OF.test(text)) return undefined;
  return isFormOf(definition) ? getFormOfLemma(definition) : getPlainFormOfLemma(definition);
}

/**
 * The one word a page's senses in a language are all forms of. A page with a meaning of its own (weiß "white",
 * beside its form of wissen), or with forms of two different words, has none, as the line decides which it is.
 * With the type the word was saved as, only that type's senses count, when the page has any: éternelle saved as an
 * adjective is a form of éternel, though the noun is a flower.
 */
export function parseBaseForm(response: unknown, language: string, partOfSpeech?: PartOfSpeech): string | undefined {
  if (!response || typeof response !== 'object') return undefined;
  const target = getWiktionaryLanguage(language).toLowerCase();
  const lemmas = new Set<string>();
  // The forms listed under "inflection of prêter:", which the API repeats as definitions of their own
  const subForms = new Set<string>();
  const all = Object.values(response as Record<string, DefinitionSection[]>)
    .flatMap((sections) => (Array.isArray(sections) ? sections : []))
    .filter((section) => section.language?.toLowerCase() === target);
  const ofType = partOfSpeech ? all.filter((section) => normalizePartOfSpeech(section.partOfSpeech) === partOfSpeech) : [];
  for (const section of ofType.length ? ofType : all) {
    for (const { definition: rawDefinition } of section.definitions ?? []) {
      const definition = rawDefinition && removeQuotations(rawDefinition);
      const text = definition ? stripDefinitionHtml(definition) : '';
      if (!definition || !text || subForms.has(text) || isPlaceholderDefinition(definition)) continue;
      const lemma = getInflectionLemma(definition);
      if (!lemma) return undefined;
      lemmas.add(lemma);
      for (const [, item] of definition.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) subForms.add(stripDefinitionHtml(item));
    }
  }
  return lemmas.size === 1 ? [...lemmas][0] : undefined;
}

/**
 * The base form to set for a word, following chains of forms to their end. Resolves undefined when the word
 * has none, and rejects when its page can't be read.
 */
export async function readWiktionaryBaseForm(word: string, language: string, partOfSpeech?: PartOfSpeech): Promise<string | undefined> {
  // Ahead of the other lookups: it takes a few requests one after another, and the open word shows it (LYR-500)
  const baseOfTitle = async (title: string) => parseBaseForm(await fetchDefinitionResponse(title, true), language, partOfSpeech);
  let base = await baseOfTitle(word);
  // A capitalized word, e.g. first in a line, whose own page is missing
  if (!base && word !== word.toLowerCase() && !(await fetchDefinitionResponse(word))) base = await baseOfTitle(word.toLowerCase());
  for (let depth = 1; base && depth < MAX_LEMMA_DEPTH; depth++) {
    const next = await baseOfTitle(base);
    if (!next || next === base || next === word) break;
    base = next;
  }
  // A French phrase without a page is a form or spelling of its entry, e.g. maîtres mots of maître-mot
  if (!base && isFrenchPhrase(word, language) && !(await fetchDefinitionResponse(word))) [base] = await fullFormsFor(word, language);
  // With no English entry, the language's own Wiktionary may say
  base ??= await getNativeWiktionaryBaseForm(word, language);
  return base && base.toLowerCase() !== word.toLowerCase() ? base : undefined;
}

/**
 * The words this one is a form of, following chains like vidée -> vidé -> vider, e.g. vouloir for veux.
 * Resolves [] when it isn't a form of anything or the page can't be read.
 */
export async function getWiktionaryLemmas(word: string, language: string): Promise<string[]> {
  const readAs = meaningsKey(language);
  const known = lemmaResults.get(keptUnder(word, readAs));
  if (known) return known;
  const lemmas: string[] = [];
  const visit = async (title: string, depth: number) => {
    const entry = parseEntry(await fetchDefinitionResponse(title), language);
    for (const lemma of entry.lemmas.filter((l) => l !== title && l !== word).slice(0, MAX_LEMMAS)) {
      if (lemmas.includes(lemma)) continue;
      lemmas.push(lemma);
      if (depth < MAX_LEMMA_DEPTH) await visit(lemma, depth + 1);
    }
  };
  try {
    await visit(word, 1);
    if (lemmas.length === 0 && word !== word.toLowerCase()) await visit(word.toLowerCase(), 1);
    // e.g. warten for gewartet, which has no page of its own
    const participleLemma = lemmas.length === 0 ? await findGermanParticipleLemma(word, language) : undefined;
    if (participleLemma) lemmas.push(participleLemma);
    lemmaResults.set(keptUnder(word, readAs), lemmas);
    readListeners.forEach((listener) => listener({ word, language, readAs, lemmas, at: Date.now() }));
  } catch {
    // No hint is better than a wrong one
  }
  return lemmas;
}

const ALTERNATIVE_SPELLING_OF =
  /\b(?:spelling|orthography|writing|variant|romanization)\s+of\b|\b(?:alternative|alt\.?|obsolete|dated|archaic|nonstandard|non-standard|superseded|rare|uncommon|older|former)\s+form\s+of\b/i;

/**
 * The page a word's page says it is only another spelling of, e.g. heiß for heiss's "Alternative spelling
 * of heiß", or undefined when it isn't one
 */
export function getAlternativeSpellingTarget(section: string): string | undefined {
  const text = section.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  if (!ALTERNATIVE_SPELLING_OF.test(text)) return undefined;
  return getFormOfLemmas(section)[0];
}

/**
 * The page titles to look a word up under, in order. Case only goes from upper to lower, e.g. Vas-y to
 * vas-y but never gia to the name Gia. A lowercase Italian word can have lost its accent, e.g. gia for già
 */
function pageTitles(word: string, language: string): string[] {
  const lower = word.toLowerCase();
  return word === lower ? [word, ...italianAccentedSpellings(word, language)] : [word, lower, ...italianAccentedSpellings(lower, language)];
}

/**
 * Definitions from the word's Wiktionary page in the given language. Titles are case-sensitive, so
 * a capitalized word with none ("Pues") is tried in lowercase too. Inflected forms without a
 * meaning of their own ("fragt") use their base form's ("fragen"). Resolves null on failure.
 */
const definitionResults = new Map<string, { definitions: WiktionaryDefinition[]; at: number }>();
const lemmaResults = new Map<string, string[]>();
const keptUnder = (word: string, readAs: string) => {
  const { language, suffix } = splitMeaningsKey(readAs);
  return `${getWiktionaryLanguage(languageKey(language)).toLowerCase()}${suffix}\u0000${word}`;
};
const definitionKey = (word: string, language: string) => keptUnder(word, meaningsKey(language));

/** Definitions already known for a word, e.g. read from Wiktionary in an earlier session, so they aren't asked for again; `readAs` is their meaningsKey */
export function seedWiktionaryDefinitions(word: string, readAs: string, definitions: WiktionaryDefinition[]): void {
  if (definitions.length > 0) definitionResults.set(keptUnder(word, readAs), { definitions, at: Date.now() });
}

/** What was read about a word: its meanings ([] when it has none) or the words it's a form of */
export interface WiktionaryRead {
  word: string;
  language: string;
  /** The meaningsKey it was read under, when not just the language */
  readAs?: string;
  definitions?: WiktionaryDefinition[];
  lemmas?: string[];
  /** When, in ms */
  at: number;
}

const readListeners = new Set<(read: WiktionaryRead) => void>();

/** Calls back with each word read from Wiktionary, not with failures or what was known already */
export function onWiktionaryRead(listener: (read: WiktionaryRead) => void): () => void {
  readListeners.add(listener);
  return () => readListeners.delete(listener);
}

/** What an earlier session or another device read, used in place of asking again; what this session read stays when it's newer. `language` is its meaningsKey */
export function seedWiktionaryRead({ word, language, definitions, lemmas, at }: WiktionaryRead): void {
  const key = keptUnder(word, language);
  if (definitions && !((definitionResults.get(key)?.at ?? -1) >= at)) definitionResults.set(key, { definitions, at });
  if (lemmas && !lemmaResults.has(key)) lemmaResults.set(key, lemmas);
}

/** How old the meanings kept for a word can be when it's opened in Word Details, before they're read again */
const RECHECK_MS = 30 * 86_400_000;

/** The definitions already read for a word this session, without asking Wiktionary */
export function peekWiktionaryDefinitions(word: string, language: string): WiktionaryDefinition[] | undefined {
  return definitionResults.get(definitionKey(word, language))?.definitions;
}

/** recheck: the word is opened, so meanings read long ago, or none, are asked for again */
export async function getWiktionaryDefinitions(word: string, language: string, { recheck = false } = {}): Promise<WiktionaryDefinition[] | null> {
  // Learn from can change while it's read
  const readAs = meaningsKey(language);
  const known = definitionResults.get(keptUnder(word, readAs));
  if (known && !(recheck && (known.definitions.length === 0 || Date.now() - known.at > RECHECK_MS))) return known.definitions;
  const fetched = await fetchWiktionaryDefinitions(word, language);
  const definitions = fetched && fetched.map((d) =>
    isGivenNameDefinition(d.text) ? { ...d, text: nameMeaning(word), description: d.text } : d);
  // Failures (null) are asked again next time
  if (!definitions) return known?.definitions ?? null;
  const at = Date.now();
  definitionResults.set(keptUnder(word, readAs), { definitions, at });
  readListeners.forEach((listener) => listener({ word, language, readAs, definitions, at }));
  return definitions;
}

/** Suggestions from one page of Vietnamese Wiktionary, its base forms' too, as getDefinitionsForTitle reads the English one's */
async function getVietnameseForTitle(title: string, language: string, depth: number): Promise<WiktionaryDefinition[]> {
  const html = await fetchWiktionaryHtml('vi', title);
  const entry = html ? parseVietnamesePage(html, vietnameseSections(language) ?? []) : undefined;
  if (!entry) return [];
  const own = entry.glosses.length > 0 ? entry.glosses : entry.definitions.length > 0 ? [entry.definitions] : [];
  const sources: { list: WiktionaryDefinition[]; limit?: number }[] = own.map((list) => ({ list }));
  if (depth < MAX_LEMMA_DEPTH) {
    for (const { word, partOfSpeech } of entry.lemmas.filter((l) => l.word !== title).slice(0, MAX_LEMMAS)) {
      const all = await getVietnameseForTitle(word, language, depth + 1);
      // The verb loves means what the verb love does before what the noun does
      const list = [...all.filter((d) => d.partOfSpeech === partOfSpeech), ...all.filter((d) => d.partOfSpeech !== partOfSpeech)];
      if (list.length > 0) sources.push({ list, limit: own.length > 0 ? MAX_LEMMA_SUGGESTIONS : Infinity });
    }
  }
  return mergeSuggestions(sources);
}

/**
 * A word's meanings on Vietnamese Wiktionary, [] when it has none there. It lacks many forms, e.g. goes, so those
 * the English one knows the base form of take that word's.
 */
async function getVietnameseDefinitions(word: string, language: string): Promise<WiktionaryDefinition[]> {
  for (const title of pageTitles(word, language)) {
    const definitions = await getVietnameseForTitle(title, language, 0);
    if (definitions.length > 0) return definitions;
  }
  for (const lemma of await getWiktionaryLemmas(word, language)) {
    const definitions = await getVietnameseForTitle(lemma, language, 1);
    if (definitions.length > 0) return definitions;
  }
  return [];
}

async function fetchWiktionaryDefinitions(word: string, language: string): Promise<WiktionaryDefinition[] | null> {
  try {
    // A word it doesn't have gets its English meanings
    if (readsVietnamese(language)) {
      const definitions = await getVietnameseDefinitions(word, language);
      if (definitions.length > 0) return definitions;
    }
    for (const title of pageTitles(word, language)) {
      const definitions = await getDefinitionsForTitle(title, language, 0);
      if (definitions.length > 0) return definitions;
    }
    // A Chinese word with no page of its own, e.g. a compound of simplified characters, means what its traditional spelling does
    for (const title of await chineseTraditionalSpellings(word, language)) {
      const definitions = await getDefinitionsForTitle(title, language, 1);
      if (definitions.length > 0) return definitions;
    }
    // A German ge- past participle without a page of its own means what its verb does, e.g. gewartet
    const lemma = await findGermanParticipleLemma(word, language);
    if (lemma) return getDefinitionsForTitle(lemma, language, 1);
    // A Swiss or reformed spelling without a page, e.g. heiss for heiß
    for (const title of germanEszettForms(word, language)) {
      const definitions = await getDefinitionsForTitle(title, language, 1);
      if (definitions.length > 0) return definitions;
    }
    return [];
  } catch (error) {
    console.warn(`Wiktionary definitions failed for "${word}":`, error);
    return null;
  }
}

const PARSE_API_URL =
  'https://en.wiktionary.org/w/api.php?action=parse&format=json&formatversion=2&redirects=1&prop=text&origin=*&page=';
const MAX_AUDIO = 6;
const MAX_IPA = 3;

export interface WiktionaryAudio {
  /** Commons file name, e.g. "De-Liebe.ogg" */
  title: string;
  url: string;
  /** Where the speaker is from, e.g. "Germany (Berlin)"; empty when the entry doesn't say */
  label: string;
}

/** The HTML of one language's section of a rendered page, e.g. everything under the "German" heading */
export function getLanguageSection(html: string, language: string): string | undefined {
  const id = getWiktionaryLanguage(language).trim().replace(/ /g, '_');
  // Each level-2 heading starts a language, e.g. '<div class="mw-heading mw-heading2 ..."><h2 id="German">'
  for (const section of html.split(/<div\b[^>]*class="[^"]*\bmw-heading2\b[^"]*"[^>]*>/i).slice(1)) {
    // The mobile skin puts an expand icon before the h2
    const heading = section.match(/<h2\b[^>]*\bid="([^"]+)"/i)?.[1];
    if (heading?.toLowerCase() === id.toLowerCase()) return section;
  }
  return undefined;
}

/** Absolute URL of an audio source's src attribute, which is protocol-relative and HTML-escaped */
function audioUrl(src: string): string {
  const url = src.replace(/&amp;/g, '&');
  return url.startsWith('//') ? `https:${url}` : url;
}

/**
 * Pronunciation recordings in the language's section of a rendered page (the parse API's HTML). Each
 * one prefers the MP3 transcode, which every platform can play, over the original Ogg or WAV.
 */
export function parseAudio(html: string, language: string): WiktionaryAudio[] {
  const section = getLanguageSection(html, language);
  if (!section) return [];
  const audio: WiktionaryAudio[] = [];
  // e.g. '<table class="audiotable"><tr><td>Audio (Germany (Berlin)):</td><td class="audiofile"><audio ...>'
  for (const [table] of section.matchAll(/<table\b[^>]*class="audiotable"[\s\S]*?<\/table>/gi)) {
    const element = table.match(/<audio\b([^>]*)>([\s\S]*?)<\/audio>/i);
    if (!element) continue;
    const title = stripDefinitionHtml(element[1].match(/\bdata-mwtitle="([^"]+)"/)?.[1] ?? '');
    const sources = [...element[2].matchAll(/<source\b([^>]*)>/gi)].map(([, attributes]) => ({
      src: attributes.match(/\bsrc="([^"]+)"/)?.[1],
      type: attributes.match(/\btype="([^"]+)"/)?.[1] ?? '',
    }));
    const source = sources.find((s) => s.src && s.type.startsWith('audio/mpeg')) ?? sources.find((s) => s.src);
    if (!source?.src || audio.some((a) => a.title === title)) continue;
    const label = stripDefinitionHtml(table.match(/<td\b[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? '')
      .replace(/^Audio\b\s*/i, '')
      .replace(/:$/, '')
      .replace(/^\((.*)\)$/, '$1')
      .trim();
    audio.push({ title, url: audioUrl(source.src), label });
  }
  // Standard German first: Germany recordings (De-...) before Austrian (De-at-...) and Swiss ones
  const rank = (a: WiktionaryAudio) =>
    /^(File:|Datei:)?De-(at|ch)-/i.test(a.title) || /\b(Austria|Switzerland)\b/i.test(a.label) ? 1 : 0;
  return audio.map((a, i) => ({ a, i })).sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i).map(({ a }) => a);
}

/**
 * Phonemic IPA transcriptions in the language's section of a rendered page, e.g. "/ˈliːbə/", without
 * rhymes ("-iːbə") or partial ones ("/-ˈmoɹ/"). Narrow transcriptions ("[ko.ɾaˈθõn]") are used only
 * when there's no phonemic one, e.g. "[ˈʃtɔɪ̯ɐbəˌʁaːtɐ]" for Steuerberater.
 */
export function parseIpa(html: string, language: string, { affix = false } = {}): string[] {
  const section = getLanguageSection(html, language);
  if (!section) return [];
  const phonemic: string[] = [];
  const narrow: string[] = [];
  // An affix's own page writes its IPA with the hyphen, e.g. "/-ɪçkaɪ̯t/" on -igkeit
  const start = affix ? '' : '-';
  const phonemicPattern = new RegExp(`^/[^${start}/][^/]*/$`);
  const narrowPattern = new RegExp(`^\\[[^${start}\\]][^\\]]*\\]$`);
  for (const [, span] of section.matchAll(/<span\b[^>]*class="IPA\b[^"]*"[^>]*>([\s\S]*?)<\/span>/gi)) {
    const text = stripDefinitionHtml(span);
    if (phonemicPattern.test(text) && !phonemic.includes(text)) phonemic.push(text);
    else if (narrowPattern.test(text) && !narrow.includes(text)) narrow.push(text);
  }
  return (phonemic.length > 0 ? phonemic : narrow).slice(0, MAX_IPA);
}

export interface WiktionaryPronunciation {
  /** The IPA came from the language's own Wiktionary, not the English page */
  native?: boolean;
  ipa: string[];
  /** Portuguese: the IPA Wiktionary tags Brazil and Portugal, `ipa` having both, Brazilian first */
  regional?: RegionalIpa;
  audio: WiktionaryAudio[];
  /**
   * The words the IPA was put together from when the entry has none of its own, e.g. ["leicht", "-igkeit"]
   * for Leichtigkeit, so it can be shown as a guess
   */
  derivedFrom?: string[];
}

const MAX_PARTS = 4;
// How many pages down a part's IPA is looked for, e.g. scheißkalt -> scheiß- -> Scheiß
const MAX_PART_DEPTH = 3;

/**
 * The pages a word is made of, from its etymology in the language's section, e.g. ["leicht", "-igkeit"] for
 * Leichtigkeit's "leicht +‎ -igkeit" or ["Steuer", "Berater"] for Steuerberater. Only a run of links to the
 * same language joined by "+" counts, so "From Middle High German līhtecheit" gives none.
 */
export function parseEtymologyParts(html: string, language: string): string[] {
  const section = getLanguageSection(html, language);
  if (!section) return [];
  const anchor = getWiktionaryLanguage(language).trim().replace(/ /g, '_').toLowerCase();
  // Every Etymology (or "Etymology 1") heading up to the next heading
  const etymologies = section.split(/<div\b[^>]*class="[^"]*\bmw-heading\b[^"]*"[^>]*>/i)
    .filter((part) => /^\s*<h[3-6]\b[^>]*\bid="Etymology(?:_\d+)?"/i.test(part));
  for (const etymology of etymologies) {
    for (const [, paragraph] of etymology.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      // e.g. '<i class="Latn mention" lang="de"><a href="/wiki/leicht#German" title="leicht">leicht</a></i>'
      const mentions = [...paragraph.matchAll(/<i\b[^>]*class="[^"]*\bmention\b[^"]*"[^>]*>([\s\S]*?)<\/i>/gi)];
      let run: string[] = [];
      let end = -1;
      for (const mention of mentions) {
        const href = mention[1].match(/<a\b[^>]*\bhref="\/wiki\/([^"#]+)#([^"]+)"/i);
        const title = href && decodeURIComponent(href[1]).replace(/_/g, ' ');
        const sameLanguage = !!href && href[2].toLowerCase() === anchor;
        // Only glosses, like '(“tax”)', and the "+" between this mention and the one before
        const between = stripDefinitionHtml(paragraph.slice(end, mention.index))
          .replace(/\([^)]*\)/g, '')
          .replace(/[\s\u200e\u200f]/g, '');
        const joined = end >= 0 && between === '+';
        if (run.length > 1 && !joined) break;
        run = title && sameLanguage ? (joined ? [...run, title] : [title]) : [];
        end = mention.index + mention[0].length;
      }
      if (run.length > 1 && run.length <= MAX_PARTS) return run;
    }
  }
  return [];
}

// Languages whose Wiktionary IPA doesn't mark stress, so none is added to a one-syllable first part
const UNMARKED_STRESS = new Set(['french', 'japanese', 'korean', 'chinese', 'mandarin', 'cantonese', 'vietnamese', 'thai', 'indonesian', 'malay']);

/**
 * One IPA from its parts', e.g. /laɪ̯çt/ + /-ɪçkaɪ̯t/ -> /ˈlaɪ̯çtɪçkaɪ̯t/ or /ˈʃtɔɪ̯ɐ/ + /bəˈʁaːtɐ/ ->
 * /ˈʃtɔɪ̯ɐbəˌʁaːtɐ/. The first stressed word keeps the main stress and later ones get a secondary
 * stress, as in compounds, unless a stressed suffix takes it, e.g. -ei in Bäckerei.
 */
export function joinIpa(parts: { title: string; ipa: string }[], language: string): string {
  const cleaned = parts.map(({ title, ipa }) => ({
    suffix: title.startsWith('-'),
    affix: title.startsWith('-') || title.endsWith('-'),
    ipa: ipa.trim().replace(/^[/[]|[/\]]$/g, '').replace(/^[-‿]+|[-‿]+$/g, '').trim(),
  }));
  const narrow = parts.some(({ ipa }) => ipa.trim().startsWith('['));
  const stressedSuffix = cleaned.some((part) => part.suffix && part.ipa.includes('ˈ'));
  const marksStress = !UNMARKED_STRESS.has(getWiktionaryLanguage(language).trim().toLowerCase());
  let stressed = false;
  const joined = cleaned.map((part) => {
    let ipa = part.ipa;
    if (stressedSuffix && !part.suffix) ipa = ipa.replace(/ˈ/g, '');
    else if (stressed) {
      ipa = ipa.replace(/ˈ/g, 'ˌ');
      // A later one-syllable word gets a secondary stress too, e.g. kalt in /ˈʃaɪ̯sˌkalt/
      if (!/[ˌ]/.test(ipa) && !part.affix && marksStress) ipa = `ˌ${ipa}`;
    }
    else if (!ipa.includes('ˈ') && !part.affix && marksStress && !stressedSuffix) ipa = `ˈ${ipa.replace(/^ˌ/, '')}`;
    if (ipa.includes('ˈ')) stressed = true;
    return ipa;
  }).join('');
  return narrow ? `[${joined}]` : `/${joined}/`;
}

/**
 * The one word in the language an etymology names, e.g. Scheiß in scheiß-'s "From Scheiß", for a page
 * that isn't made of parts
 */
export function parseEtymologySource(html: string, language: string): string | undefined {
  const section = getLanguageSection(html, language);
  if (!section) return undefined;
  const anchor = getWiktionaryLanguage(language).trim().replace(/ /g, '_').toLowerCase();
  const etymology = section.split(/<div\b[^>]*class="[^"]*\bmw-heading\b[^"]*"[^>]*>/i)
    .find((part) => /^\s*<h[3-6]\b[^>]*\bid="Etymology(?:_\d+)?"/i.test(part));
  const paragraph = etymology?.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1];
  if (!paragraph) return undefined;
  for (const [, mention] of paragraph.matchAll(/<i\b[^>]*class="[^"]*\bmention\b[^"]*"[^>]*>([\s\S]*?)<\/i>/gi)) {
    const href = mention.match(/<a\b[^>]*\bhref="\/wiki\/([^"#]+)#([^"]+)"/i);
    if (href && href[2].toLowerCase() === anchor) return decodeURIComponent(href[1]).replace(/_/g, ' ');
  }
  return undefined;
}

/**
 * An affix's IPA from the word it comes from, e.g. scheiß- from Scheiß, or from Scheiße without its -e.
 * Undefined when the word is spelled otherwise.
 */
export function affixIpaFromWord(affix: string, word: string, wordIpa: string): string | undefined {
  const bare = affix.replace(/^-|-$/g, '').toLowerCase();
  const lowerWord = word.toLowerCase();
  if (lowerWord === bare) return wordIpa;
  if (lowerWord === `${bare}e` && /ə[/\]]$/.test(wordIpa.trim())) return wordIpa.trim().replace(/ə([/\]])$/, '$1');
  return undefined;
}

/**
 * A part's first IPA, from its page or, failing that, from its own parts (-igkeit's -ig + -keit) or the
 * word it comes from (scheiß-'s Scheiß), going down up to depth more pages. The title is the part's
 * without the hyphen when its IPA is a whole word's, so it's stressed like one.
 */
async function getPartIpa(title: string, language: string, depth: number): Promise<{ title: string; ipa: string } | undefined> {
  const html = await fetchPageHtml(title);
  if (!html) return undefined;
  const affix = title.startsWith('-') || title.endsWith('-');
  const ipa = parseIpa(html, language, { affix })[0];
  if (ipa) return { title, ipa };
  if (depth <= 0) return undefined;
  const derived = await getDerivedIpa(html, language, depth - 1);
  if (derived) return { title, ipa: derived.ipa };
  const source = affix ? parseEtymologySource(html, language) : undefined;
  if (!source || source === title) return undefined;
  const sourceIpa = await getPartIpa(source, language, depth - 1);
  const fromWord = sourceIpa && affixIpaFromWord(title, sourceIpa.title, sourceIpa.ipa);
  return fromWord ? { title: title.replace(/^-|-$/g, ''), ipa: fromWord } : undefined;
}

/** The IPA put together from the word's etymology parts, when every part has one */
async function getDerivedIpa(html: string, language: string, depth: number): Promise<{ ipa: string; parts: string[] } | undefined> {
  const parts = parseEtymologyParts(html, language);
  if (parts.length < 2) return undefined;
  const ipas = await Promise.all(parts.map((title) => getPartIpa(title, language, depth)));
  if (ipas.some((ipa) => !ipa)) return undefined;
  return { ipa: joinIpa(ipas.map((part) => part!), language), parts };
}

const pageRequests = new Map<string, Promise<string | null>>();

/** A page's rendered HTML, or null when there's no page with that title. `keep` false: not held in memory once it's read */
export function fetchPageHtml(title: string, { keep = true } = {}): Promise<string | null> {
  const cached = pageRequests.get(title);
  if (cached) return cached;

  const request = wiktionaryFetch(PARSE_API_URL + encodeURIComponent(title))
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((json: { parse?: { text?: string }; error?: { code?: string; info?: string } }) => {
      if (json.error?.code === 'missingtitle') return null;
      if (typeof json.parse?.text !== 'string') throw new Error(json.error?.info ?? 'No page text');
      return json.parse.text;
    })
    .catch((error) => {
      pageRequests.delete(title);
      throw error;
    });
  pageRequests.set(title, request);
  if (!keep) void request.then(() => pageRequests.delete(title), () => {});
  return request;
}

/** Forms an inflected word sounds the same as, without its silent ending, e.g. "rire" for "rires" */
export function soundAlikeForms(word: string, language: string): string[] {
  const endings = isLanguage(language, 'French') ? FRENCH_SILENT_ENDINGS : [];
  return endings
    .filter(([ending]) => word.length > ending.length + 1 && word.endsWith(ending))
    .map(([ending, replacement]) => word.slice(0, -ending.length) + replacement);
}

/** Every base form the form-of definitions in a language section link to, e.g. fangen for fang */
export function getFormOfLemmas(section: string): string[] {
  const lemmas: string[] = [];
  for (const [link] of section.matchAll(/<span\b[^>]*class="form-of-definition-link"[^>]*>[\s\S]*?<\/a>/gi)) {
    const lemma = getFormOfLemma(link);
    if (lemma && !lemmas.includes(lemma)) lemmas.push(lemma);
  }
  return lemmas;
}

/**
 * IPA and pronunciation recordings from the word's Wiktionary page in the given language, trying the
 * other casing too like getWiktionaryDefinitions. An inflected form without IPA of its own takes the IPA
 * of the form it sounds like, e.g. rires from rire. Resolves null on failure.
 */
export async function getWiktionaryPronunciation(word: string, language: string): Promise<WiktionaryPronunciation | null> {
  const pronunciation = await getPagePronunciation(word, language);
  if (!pronunciation || pronunciation.audio.length > 0 || !mayBorrowAudio(word, language)) return pronunciation;
  try {
    return (await borrowPluralAudio(word, language, pronunciation)) ?? pronunciation;
  } catch {
    // The word's own IPA is still worth showing
    return pronunciation;
  }
}

/** Whether a word without recordings of its own may play another form's: a French plural */
export function mayBorrowAudio(word: string, language: string): boolean {
  return isLanguage(language, 'French') && /[sx]$/i.test(word);
}

// Endings whose feminine -e (or -le after -el) isn't heard, e.g. amie, bleue, locale, noire, conflictuelle
const SAME_SOUND_FEMININE = /(?:[éiu]|[aiou]l|oir)$/;

/** Spelled so that it sounds like the base form: conflictuel for conflictuelle, ami for amie, but not petit for petite */
function sameSpellingSound(form: string, base: string): boolean {
  return form === base || (base.endsWith('el') && form === base + 'le') || (SAME_SOUND_FEMININE.test(base) && form === base + 'e');
}

const bareIpa = (ipa: string) => ipa.replace(/[/\[\]().ˈˌ‿\s]/g, '');

/**
 * A French plural's page rarely has a recording, e.g. conflictuelles "feminine plural of conflictuel". The
 * silent plural ending doesn't change the sound, so it takes the singular's (conflictuelle), else the base
 * form's (conflictuel) when both sound the same: never cheval's for chevaux, nor petit's for petites
 */
async function borrowPluralAudio(word: string, language: string, pronunciation: WiktionaryPronunciation): Promise<WiktionaryPronunciation | null> {
  const lower = word.toLowerCase();
  const page = (await fetchPageHtml(word)) ?? (word === lower ? null : await fetchPageHtml(lower));
  const section = page ? getLanguageSection(page, language) : undefined;
  if (!section || !/\bplural\s+of\b/i.test(section.replace(/<[^>]+>/g, ' '))) return null;
  const singular = lower.slice(0, -1);
  const own = pronunciation.ipa.map(bareIpa);
  for (const title of new Set([singular, ...getFormOfLemmas(section)])) {
    const html = await fetchPageHtml(title);
    if (!html) continue;
    const audio = parseAudio(html, language).slice(0, MAX_AUDIO);
    if (audio.length === 0) continue;
    const ipa = parseIpa(html, language);
    const same = title === singular || (own.length > 0 ? ipa.some((i) => own.includes(bareIpa(i))) : sameSpellingSound(singular, title));
    if (same) return { ...pronunciation, ipa: pronunciation.ipa.length > 0 ? pronunciation.ipa : ipa, audio };
  }
  return null;
}

async function getPagePronunciation(word: string, language: string, followed = 0): Promise<WiktionaryPronunciation | null> {
  const lower = word.toLowerCase();
  let found: { html: string; pronunciation: WiktionaryPronunciation } | undefined;
  try {
    const accented = italianAccentedSpellings(lower, language);
    for (const title of pageTitles(word, language)) {
      // An accented spelling only stands in for a word with no entry in the language, e.g. gia but not da
      const guess = accented.includes(title);
      if (guess && found && getLanguageSection(found.html, language)) break;
      const html = await fetchPageHtml(title);
      if (!html || (guess && !getLanguageSection(html, language))) continue;
      const regional = isPortugueseLanguage(language) ? parseRegionalIpa(getLanguageSection(html, language) ?? '') : undefined;
      const pronunciation: WiktionaryPronunciation = {
        ipa: regional && regional.br.length + regional.pt.length > 0 ? [...regional.br, ...regional.pt] : parseIpa(html, language),
        audio: parseAudio(html, language).slice(0, MAX_AUDIO),
        ...(regional && { regional }),
      };
      if (!found || (guess && !getLanguageSection(found.html, language))) found = { html, pronunciation };
      if (pronunciation.ipa.length > 0 || pronunciation.audio.length > 0) {
        found = { html, pronunciation };
        break;
      }
    }
  } catch (error) {
    console.warn(`Wiktionary pronunciation failed for "${word}":`, error);
    return null;
  }
  const pronunciation = found?.pronunciation ?? { ipa: [], audio: [] };
  const section = found && getLanguageSection(found.html, language);
  if (pronunciation.ipa.length > 0) return pronunciation;
  // With none on English Wiktionary, the language's own Wiktionary's comes before any guess
  const native = followed === 0 ? await getNativeWiktionaryIpa(word, language) : undefined;
  if (native) {
    // Portuguese fills its Brazilian box, the accent that Wiktionary lists first
    const regional = isPortugueseLanguage(language) ? { br: [native], pt: [] } : undefined;
    return { ...pronunciation, ipa: [native], native: true, ...(regional && { regional }) };
  }
  // A simplified Chinese word's page sends readers to the traditional one for its pronunciation, e.g. 财 -> 財
  if (found && followed < 2 && isChineseLanguage(language)) {
    const target = parseChineseSeeTarget(found.html);
    if (target && target !== word) {
      const traditional = await getPagePronunciation(target, language, followed + 1);
      if (traditional) return traditional;
    }
  }
  try {
    // A ge- past participle, e.g. gewartet from warten, aufgehört from aufhören, with or without a page
    const participle = await getParticipleIpa(word, section, language);
    if (participle) return { ...pronunciation, ipa: [participle.ipa], derivedFrom: [participle.lemma] };
  } catch {
    // The word's own recordings are still worth showing
  }
  // Another spelling of a word, e.g. heiss for heiß, or heiss with no page at all, sounds like it
  if (followed < 2) {
    try {
      const target = section ? getAlternativeSpellingTarget(section) : undefined;
      const targets = target && target.toLowerCase() !== lower ? [target] : [];
      // Also when the page exists but says nothing useful, e.g. a Swiss draussen
      if (!targets.length) targets.push(...germanEszettForms(word, language));
      for (const title of targets) {
        const sameSound = await getPagePronunciation(title, language, followed + 1);
        if (sameSound?.ipa.length) return { ...pronunciation, ipa: sameSound.ipa, audio: pronunciation.audio.length ? pronunciation.audio : sameSound.audio };
      }
    } catch {
      // The word's own recordings are still worth showing
    }
  }
  if (!found || !section) return pronunciation;
  // Only an inflection's ending is silent, e.g. not moment's
  if (isFormOf(section)) {
    for (const form of soundAlikeForms(lower, language)) {
      try {
        const html = await fetchPageHtml(form);
        const ipa = html ? parseIpa(html, language) : [];
        // Only the first, since the page lists others too, e.g. rire's /ʁjɑ̃/ besides /ʁiʁ/
        if (ipa.length > 0) return { ...pronunciation, ipa: ipa.slice(0, 1) };
      } catch {
        // The word's own recordings are still worth showing
      }
    }
  }
  try {
    // e.g. fang from fangen
    const stem = await getStemIpa(word, section, language);
    if (stem) return { ...pronunciation, ipa: [stem.ipa], derivedFrom: [stem.lemma] };
  } catch {
    // The word's own recordings are still worth showing
  }
  try {
    // e.g. Leichtigkeit from leicht +‎ -igkeit
    const derived = await getDerivedIpa(found.html, language, MAX_PART_DEPTH);
    if (derived) return { ...pronunciation, ipa: [derived.ipa], derivedFrom: derived.parts };
  } catch {
    // The word's own recordings are still worth showing
  }
  return pronunciation;
}
