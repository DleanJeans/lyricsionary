// The target language's own Wiktionary (fr.wiktionary.org for French), shown when English Wiktionary
// has no entry for the word in that language
import { LANGUAGES, isSameLanguage } from '../constants/languages';
import { fetchPageHtml, getLanguageSection, hasWiktionaryEntry, isMissingPage, wiktionaryPagePaths } from './wiktionary';
import { wiktionaryFetch } from './wiktionaryFetch';
import { canReadNativeWiktionary, parseNativeBaseForm, parseNativeIpa, parseNativeVariants } from './nativeWiktionaryPage';

// Languages whose code isn't their Wiktionary's subdomain, or that have no Wiktionary of their own
const SUBDOMAINS: Record<string, string | null> = {
  en: null,
  haw: null,
  ht: null,
  yue: 'zh',
};

/** The subdomain of a language's own Wiktionary, e.g. "fr"; null for English and languages without one */
export function nativeWiktionaryCode(language: string): string | null {
  const found = LANGUAGES.find((entry) => isSameLanguage(entry.name, language));
  if (!found) return null;
  return found.code in SUBDOMAINS ? SUBDOMAINS[found.code] : found.code;
}

const entryChecks = new Map<string, Promise<boolean | null>>();

function hasNativeEntry(code: string, word: string): Promise<boolean | null> {
  const key = `${code}:${word}`;
  const cached = entryChecks.get(key);
  if (cached) return cached;
  const check = wiktionaryFetch(
    `https://${code}.wiktionary.org/w/api.php?action=query&format=json&formatversion=2&origin=*&titles=${encodeURIComponent(word)}`
  )
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((json) => !isMissingPage(json))
    .catch((error) => {
      console.warn(`${code}.wiktionary entry check failed for "${word}":`, error);
      entryChecks.delete(key);
      return null;
    });
  entryChecks.set(key, check);
  return check;
}

/** Whether English Wiktionary is known to have nothing for the word in the language; false when unsure */
async function missingOnEnglish(word: string, language: string): Promise<boolean> {
  let exists = await hasWiktionaryEntry(word);
  // A capitalized word's page is often the lowercase one
  if (exists === false && word !== word.toLowerCase()) {
    word = word.toLowerCase();
    exists = await hasWiktionaryEntry(word);
  }
  if (exists !== true) return exists === false;
  // Pages split by language name ("a", "i") have every language
  if (wiktionaryPagePaths(word).length > 1) return false;
  try {
    const html = await fetchPageHtml(word);
    return html !== null && !getLanguageSection(html, language);
  } catch {
    return false;
  }
}

/**
 * The page on the language's own Wiktionary to show instead of the English one: only when English
 * Wiktionary has no entry for the word in the language and the other one has a page. Else null.
 */
export async function findNativeWiktionaryPage(word: string, language: string): Promise<string | null> {
  const code = nativeWiktionaryCode(language);
  if (!code || !(await missingOnEnglish(word, language))) return null;
  const title = await nativeTitle(code, word);
  return title === null ? null : nativePageUrl(code, title);
}

const nativePageUrl = (code: string, title: string) =>
  `https://${code}.m.wiktionary.org/wiki/${encodeURIComponent(title)}?minervanightmode=1`;

// A capitalized word (first in a line) is often filed in lowercase
async function nativeTitle(code: string, word: string): Promise<string | null> {
  for (const title of new Set([word, word.toLowerCase()])) {
    if (await hasNativeEntry(code, title)) return title;
  }
  return null;
}

/** The word's page on the language's own Wiktionary, for the flag button; null for languages without one */
export async function getNativeWiktionaryUrl(word: string, language: string): Promise<string | null> {
  const code = nativeWiktionaryCode(language);
  return code ? nativePageUrl(code, (await nativeTitle(code, word)) ?? word) : null;
}

/** The Wiktionary and entry an address shows, e.g. { code: 'fr', title: 'chien' }; null for other sites */
export function wiktionaryPageOf(url: string): { code: string; title: string } | null {
  const match = /^https?:\/\/([a-z-]+)(?:\.m)?\.wiktionary\.org\/(?:wiki\/([^?#]+)|w\/index\.php\?(?:[^#]*&)?title=([^&#]+))/.exec(url);
  if (!match) return null;
  let title = match[2] ?? match[3];
  try {
    title = decodeURIComponent(title);
  } catch {}
  // Split pages ("a/languages_A_to_L") are one entry
  title = title.replace(/\/languages_(A_to_L|M_to_Z)$/, '').replace(/_/g, ' ');
  return { code: match[1], title };
}

/** Whether the address shows the language's own Wiktionary; undefined when it isn't a Wiktionary entry */
export function showsNativeWiktionary(url: string, language: string): boolean | undefined {
  const page = wiktionaryPageOf(url);
  return page ? page.code === nativeWiktionaryCode(language) : undefined;
}

/** The flag to switch Wiktionary with: the language's own, or the British one to go back; null if there's no other */
export function wiktionaryFlag(language: string, showingNative: boolean): string | null {
  if (!nativeWiktionaryCode(language)) return null;
  return showingNative ? '🇬🇧' : LANGUAGES.find((entry) => isSameLanguage(entry.name, language))!.flag;
}

const pageRequests = new Map<string, Promise<string | null>>();

function fetchNativeHtml(code: string, title: string): Promise<string | null> {
  const key = `${code}:${title}`;
  const cached = pageRequests.get(key);
  if (cached) return cached;
  const request = wiktionaryFetch(
    `https://${code}.wiktionary.org/w/api.php?action=parse&format=json&formatversion=2&redirects=1&prop=text&origin=*&page=${encodeURIComponent(title)}`
  )
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((json: { parse?: { text?: string } }) => json.parse?.text ?? null)
    .catch((error) => {
      console.warn(`${code}.wiktionary page failed for "${title}":`, error);
      pageRequests.delete(key);
      return null;
    });
  pageRequests.set(key, request);
  return request;
}

async function readNativePage(word: string, language: string): Promise<{ code: string; html: string } | null> {
  const code = nativeWiktionaryCode(language);
  if (!code || !canReadNativeWiktionary(code)) return null;
  const title = await nativeTitle(code, word);
  const html = title === null ? null : await fetchNativeHtml(code, title);
  return html ? { code, html } : null;
}

/** The IPA on the language's own Wiktionary, for a word English Wiktionary gives none */
export async function getNativeWiktionaryIpa(word: string, language: string): Promise<string | undefined> {
  const page = await readNativePage(word, language);
  return page ? parseNativeIpa(page.html, page.code) : undefined;
}

/** The base form on the language's own Wiktionary, for a word English Wiktionary has no entry for in the language */
export async function getNativeWiktionaryBaseForm(word: string, language: string): Promise<string | undefined> {
  const code = nativeWiktionaryCode(language);
  if (!code || !canReadNativeWiktionary(code) || !(await missingOnEnglish(word, language))) return undefined;
  const page = await readNativePage(word, language);
  return page ? parseNativeBaseForm(page.html, page.code, word) : undefined;
}

/**
 * Where the language's own Wiktionary leads from a phrase: the word it says the phrase is a form of (the phrase
 * itself when it isn't one), then that page's other spellings, e.g. maître mot, maître-mot for maîtres mots
 */
export async function getNativeSpellings(word: string, language: string): Promise<string[]> {
  const page = await readNativePage(word, language);
  if (!page) return [];
  const base = parseNativeBaseForm(page.html, page.code, word) ?? word;
  const basePage = base === word ? page : await readNativePage(base, language);
  return [...new Set([base, ...(basePage ? parseNativeVariants(basePage.html, basePage.code) : [])])];
}
