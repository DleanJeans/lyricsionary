import AsyncStorage from '@react-native-async-storage/async-storage';
import { persist } from '../services/storageWrites';
import { fetchWiktionaryHtml } from './nativeWiktionary';
import { normalizePartOfSpeech, type PartOfSpeech } from './partOfSpeech';
import { PARTS as VIETNAMESE_PARTS } from './vietnameseWiktionaryPage';
import { fetchPageHtml, getFormOfLemmas, getLanguageSection, stripDefinitionHtml } from './wiktionary';

/**
 * The synonyms on Wiktionary's pages for English and Vietnamese words, sense by sense, each page read once and kept
 * on the device (LYR-568). Everything that uses synonyms reads them here: the Word Editor's suggestions
 * (englishSynonyms.ts), the meaning quiz and finding a meaning in a translation (meaningSynonyms.ts).
 */

/** A sense of a word that lists synonyms. A type of the word without any has one with no words, so it's known to be there */
export interface SynonymSense {
  type: PartOfSpeech;
  words: string[];
  /** Nobody means the word this way today, e.g. "awful" for eternal */
  old?: boolean;
}

export interface SynonymPage {
  senses: SynonymSense[];
  /** The word it's a form of, e.g. carry for "carried", whose page has the synonyms this one lacks */
  base?: string;
}

// ─── Reading a page ───

const OUT_OF_USE = /^\s*\(\s*[^()]*\b(?:dated|archaic|obsolete|rare|slang|historical|vulgar)\b/i;

const unique = (words: string[]) => [...new Set(words)];

const linkedWords = (html: string) =>
  [...html.matchAll(/<a\b[^>]*\btitle="([^"]+)"/gi)]
    .map(([, title]) => stripDefinitionHtml(title).trim())
    // Thesaurus and appendix links, and links to pages not written yet
    .filter((word) => word && !/[:|\n]/.test(word) && !/\((?:page does not exist|trang chưa được viết)\)$/.test(word));

// Each heading starts a part of the page: a part of speech, or one of the lists under it
function headed(section: string): { name: string; html: string }[] {
  return section.split(/(?=<h[3-6]\b)/i).map((html) => ({
    name: stripDefinitionHtml(html.match(/^<h[3-6]\b[^>]*\bid="([^"]+)"/i)?.[1] ?? '').normalize('NFC').replace(/_\d+$/, '').replace(/_/g, ' ').toLowerCase(),
    html,
  }));
}

/** The senses with synonyms in a language's section, listed under a sense or under a "Synonyms" heading of the part of speech */
function sensesIn(section: string, typeOf: (heading: string) => PartOfSpeech | undefined, listHeading: string): SynonymSense[] {
  const parts: { type: PartOfSpeech; html: string[] }[] = [];
  for (const { name, html } of headed(section)) {
    const type = typeOf(name);
    if (type) parts.push({ type, html: [html] });
    else if (name === listHeading) parts[parts.length - 1]?.html.push(html);
  }
  return parts.flatMap(({ type, html: [own, ...lists] }) => {
    const sense = (label: string, words: string[]): SynonymSense[] =>
      words.length ? [{ type, words: unique(words), ...(OUT_OF_USE.test(label) && { old: true }) }] : [];
    const senses = [
      // Under a sense: <li>(label) the sense <dl><dd><span class="nyms synonym">Synonyms: …</span></dd></dl></li>
      ...own.split(/(?=<li\b)/i).flatMap((item) =>
        sense(
          stripDefinitionHtml(item.split(/<(?:dl|ul)\b/i)[0]),
          [...item.matchAll(/class="[^"]*\bnyms synonym\b[^"]*"([\s\S]*?)(?=<\/dd>|<i>\s*see also|$)/gi)].flatMap((m) => linkedWords(m[1]))
        )
      ),
      ...lists.flatMap((list) =>
        [...list.matchAll(/<li\b[^>]*>([\s\S]*?)(?=<\/li>|<[ou]l\b)/gi)].flatMap((m) => sense(stripDefinitionHtml(m[1]), linkedWords(m[1])))
      ),
    ];
    return senses.length ? senses : [{ type, words: [] }];
  });
}

const englishType = (heading: string) => {
  const type = normalizePartOfSpeech(heading);
  return type === 'other' ? undefined : type;
};
const vietnameseType = (heading: string) => normalizePartOfSpeech(VIETNAMESE_PARTS.find(([name]) => name.test(heading))?.[1]);

export function parseEnglishSenses(html: string): SynonymSense[] {
  const section = getLanguageSection(html, 'English');
  return section ? sensesIn(section, englishType, 'synonyms') : [];
}

export function parseVietnameseSenses(html: string): SynonymSense[] {
  // The page's Vietnamese section, up to the next language's heading
  const section = html.split(/(?=<h2\b)/i).find((s) => /^<h2\b[^>]*\bid="Tiếng_Việt"/i.test(s.normalize('NFC')));
  return section ? sensesIn(section.normalize('NFC'), vietnameseType, 'đồng nghĩa') : [];
}

async function readPage(word: string, vietnamese: boolean): Promise<SynonymPage> {
  if (vietnamese) {
    const html = await fetchWiktionaryHtml('vi', word);
    return { senses: html ? parseVietnameseSenses(html) : [] };
  }
  // Only what's read from it is kept: dozens of whole pages would fill the memory
  const html = await fetchPageHtml(word, { keep: false });
  if (!html) return { senses: [] };
  const senses = parseEnglishSenses(html);
  const section = getLanguageSection(html, 'English');
  const base = section && getFormOfLemmas(section).find((l) => l !== word);
  return base ? { senses, base } : { senses };
}

// ─── Keeping what was read ───

const STORAGE_PREFIX = '@lyricsionary_synonym_pages_';
/** Kept in parts, so a new page doesn't write thousands of others again */
const SHARDS = 16;
export const SYNONYM_PAGE_KEYS = Array.from({ length: SHARDS }, (_, i) => `${STORAGE_PREFIX}${i}`);
export const isSynonymPageKey = (key: string): boolean => key.startsWith(STORAGE_PREFIX);
/** Most pages in a part, about 4,000 in all (half a megabyte); the ones read first go first */
const MAX_PER_SHARD = 250;
/** Kept until LYR-568 without telling senses apart */
const OLD_KEY = '@lyricsionary_meaning_synonyms';

const idOf = (word: string, vietnamese: boolean) => `${vietnamese ? 'vi' : 'en'}|${word}`;

function shardOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return h % SHARDS;
}

/** A line per sense, "verb:debase|demean" with "!" before one out of use, and "=carry" for a base form */
export const packPage = ({ senses, base }: SynonymPage): string =>
  [...senses.map((s) => `${s.old ? '!' : ''}${s.type}:${s.words.join('|')}`), ...(base ? [`=${base}`] : [])].join('\n');

export function unpackPage(text: string): SynonymPage {
  const page: SynonymPage = { senses: [] };
  for (const line of text.split('\n')) {
    if (line.startsWith('=')) page.base = line.slice(1);
    const at = line.indexOf(':');
    if (at < 0 || line.startsWith('=')) continue;
    const old = line.startsWith('!');
    page.senses.push({ type: line.slice(old ? 1 : 0, at) as PartOfSpeech, words: line.slice(at + 1).split('|').filter(Boolean), ...(old && { old }) });
  }
  return page;
}

const shards = Array.from({ length: SHARDS }, () => new Map<string, SynonymPage>());
let loading: Promise<void> | undefined;
let loaded = false;

export function loadSynonymPages(): Promise<void> {
  loading ??= Promise.resolve()
    .then(() => AsyncStorage.multiGet(SYNONYM_PAGE_KEYS))
    .then((entries) => {
      entries.forEach(([, json], i) => {
        if (!json) return;
        try {
          for (const [id, text] of JSON.parse(json) as [string, string][]) if (!shards[i].has(id)) shards[i].set(id, unpackPage(text));
        } catch {
          // A part that can't be read is looked up again
        }
      });
      void AsyncStorage.removeItem(OLD_KEY).catch(() => {});
    })
    .catch((e) => console.warn('Failed to load the kept synonyms', e))
    .then(() => {
      loaded = true;
      changed();
    });
  return loading;
}

/** Whether the kept pages have been read from storage, so a page not there isn't kept */
export const synonymPagesLoaded = () => loaded;

/** The page's synonyms when they were read before, in this session or an earlier one */
export const keptSynonymPage = (word: string, vietnamese: boolean): SynonymPage | undefined => {
  const id = idOf(word, vietnamese);
  return shards[shardOf(id)].get(id);
};

const requests = new Map<string, Promise<SynonymPage>>();

/** The page's synonyms, asked of Wiktionary only the first time. Rejects when it can't be reached, to be asked again next time */
export async function getSynonymPage(word: string, vietnamese: boolean): Promise<SynonymPage> {
  if (!loaded) await loadSynonymPages();
  const kept = keptSynonymPage(word, vietnamese);
  if (kept) return kept;
  const id = idOf(word, vietnamese);
  let request = requests.get(id);
  if (!request) {
    request = readPage(word, vietnamese)
      .then((page) => {
        const at = shardOf(id);
        const shard = shards[at];
        shard.set(id, page);
        for (const oldest of [...shard.keys()].slice(0, Math.max(0, shard.size - MAX_PER_SHARD))) shard.delete(oldest);
        void persist(SYNONYM_PAGE_KEYS[at], () => JSON.stringify([...shard].map(([key, p]) => [key, packPage(p)]))).catch((e) =>
          console.warn('Saving synonyms failed', e)
        );
        if (page.base || page.senses.some((s) => s.words.length)) changed();
        return page;
      })
      .finally(() => requests.delete(id));
    requests.set(id, request);
  }
  return request;
}

// ─── Telling what's drawn from them ───

const listeners = new Set<() => void>();
let changes = 0;
let telling: ReturnType<typeof setTimeout> | undefined;
/** Pages come in one after another: what shows them is drawn again at most this often */
const TELL_MS = 150;

function changed(): void {
  changes++;
  telling ??= setTimeout(() => {
    telling = undefined;
    listeners.forEach((listener) => listener());
  }, TELL_MS);
}

/** Goes up when more synonyms are kept, for what's worked out from them and kept */
export const synonymsVersion = () => changes;

/** Calls back a moment after more synonyms are kept; returns the way to stop */
export function onSynonyms(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Forgets what was read from storage, between tests */
export function resetSynonymPagesForTests(): void {
  shards.forEach((shard) => shard.clear());
  requests.clear();
  loading = undefined;
  loaded = false;
  changes++;
}
