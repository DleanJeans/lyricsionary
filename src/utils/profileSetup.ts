import { getEndonym, getLanguageNameFromCode, LANGUAGES, searchLanguages } from '../constants/languages';

/** Set once the setup of a new profile was answered or skipped (LYR-610). Each device's own: a synced profile isn't empty */
export const PROFILE_SETUP_KEY = '@lyricsionary_profile_setup';

/** What a profile has when the app starts */
export interface ProfileContent {
  songs: unknown[];
  words: unknown[];
  books: unknown[];
  snippets: unknown[];
  learning: readonly string[];
}

export const isEmptyProfile = (p: ProfileContent) => !p.songs.length && !p.words.length && !p.books.length && !p.snippets.length && !p.learning.length;

/** Codes phones give that the languages here go by another one for */
const OTHER_CODES: Record<string, string> = { nb: 'no', nn: 'no', fil: 'tl', iw: 'he', in: 'id' };

/** The language a phone or browser is set to, by its locale ("vi-VN"), when the app has it */
export function languageOfLocale(locale: string | undefined): string | undefined {
  if (!locale) return undefined;
  const base = locale.toLowerCase().split(/[-_]/)[0];
  return getLanguageNameFromCode(OTHER_CODES[base] ?? base) ?? undefined;
}

export function deviceLanguage(): string | undefined {
  try {
    return languageOfLocale(globalThis.navigator?.language || Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return undefined;
  }
}

/** The languages a step of the setup lists. Also found by their own name ("Tiếng Việt"), for who doesn't know the English one */
export function setupLanguages(step: 'native' | 'learn', native: string, query: string) {
  const all = step === 'native' ? LANGUAGES : LANGUAGES.filter((l) => l.name !== native);
  const found = new Set(searchLanguages(all, query));
  const own = query.trim().toLowerCase();
  return all.filter((l) => found.has(l) || (!!own && getEndonym(l.name).toLowerCase().startsWith(own)));
}

/** "Start with French and Russian" */
export function startLabel(learning: readonly string[]): string {
  if (!learning.length) return 'Pick a language';
  return `Start with ${learning.length > 2 ? `${learning.length} languages` : learning.join(' and ')}`;
}

/** Library's message while it's empty: "Add a song, book or snippet in French or Russian." */
export function emptyLibraryMessage(learning: readonly string[]): string {
  if (!learning.length) return 'Add brings in a song, book or snippet.';
  const list = learning.length > 1 ? `${learning.slice(0, -1).join(', ')} or ${learning[learning.length - 1]}` : learning[0];
  return `Add a song, book or snippet in ${list}.`;
}

/** How much smaller a line `needs` wide is drawn to fit in `room`; 1 when it fits, and until both are measured */
export const fitScale = (room: number, needs: number): number => (room > 0 && needs > room ? room / needs : 1);
