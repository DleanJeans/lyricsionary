import type { WordContext, WordEntry } from '../types';
import { pickWordContext } from './meaningDisplay';
import { normalizePartOfSpeech, shownDefinition, type PartOfSpeech } from './partOfSpeech';
import { findDefinitionHighlight, isSameEnglishWord, withWordForms } from './definitionHighlight';
import { prefillsTypedMeaning } from '../languages/french';

/** The meaning a new word's card asks to guess (LYR-335), and its type */
export interface GuessSense {
  answer: string;
  partOfSpeech?: PartOfSpeech;
  /** The tapped line's own saved context, when the answer is its meaning */
  context?: WordContext;
}

/** The meaning saved for the tapped line, otherwise any saved meaning; null with none to ask about */
export function guessSense(entry: WordEntry, line: string | null | undefined, occurrence?: number, songId?: string): GuessSense | null {
  const here = line ? pickWordContext(entry.contexts, songId, line, occurrence) : null;
  const context = here?.definition?.trim() ? here : entry.contexts?.find((c) => c.definition?.trim());
  if (context?.definition) {
    const own = entry.contexts.find((c) => c.context === line && c.definition === context.definition);
    return { answer: context.definition.trim(), partOfSpeech: normalizePartOfSpeech(context.partOfSpeech), ...(own ? { context: own } : {}) };
  }
  const legacy = entry.definitions?.find((d) => d.text.trim());
  return legacy ? { answer: legacy.text.trim() } : null;
}

// Lowercase without accents, brackets, punctuation, or a leading "to" or article
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(to|a|an|the) (?=.)/, '');

// The words run together, so "well-being", "well being" and "wellbeing" are one spelling (LYR-546). Hyphens go
// first, or the "to" of "to-do" would be dropped as a leading one
const joined = (text: string) => plain(text.replace(/(?<=\p{L})[-\u2010\u2011](?=\p{L})/gu, '')).replace(/ /g, '');

// Alike but for the form of the first word ("gives up") or the last ("tax advisers")
function sameButForm(guess: string, meaning: string): boolean {
  const a = guess.split(' ');
  const b = meaning.split(' ');
  if (a.length !== b.length) return false;
  const differing = a.flatMap((word, i) => (word === b[i] ? [] : [i]));
  if (!differing.length) return true;
  const [at] = differing;
  return differing.length === 1 && (at === 0 || at === a.length - 1) && isSameEnglishWord(a[at], b[at]);
}

/**
 * The meaning a typed guess is, or undefined: any of them will do, on its own where one lists several
 * ("sinner; wrongdoer"), in any of its forms, ignoring case, accents, "to" or an article, and hyphens or spaces between words
 */
export function matchedMeaning(typed: string, meanings: string[]): string | undefined {
  const guess = plain(typed);
  if (!guess) return undefined;
  const given = meanings.filter((m) => !!m?.trim());
  const parts = given.flatMap((m) => m.replace(/\([^)]*\)/g, ' ').split(/[,;/]|\sor\s/)).map((p) => p.trim()).filter(Boolean);
  // A single meaning before the whole list it's in, so the one typed is the one named
  const listed = [...parts, ...given];
  const run = joined(typed);
  // Forms of the meanings as written only: going on from a built one reads "sing" for "singe", by way of "singing"
  return listed.find((m) => sameButForm(guess, plain(m)) || joined(m) === run) ?? listed.find((m) => withWordForms([m]).some((f) => plain(f) === guess || joined(f) === run));
}

export const guessMatches = (typed: string, meanings: string[]) => matchedMeaning(typed, meanings) !== undefined;

/**
 * Whether a right guess of another meaning becomes the line's (LYR-456), e.g. "manage" typed for arrivons saved
 * as "arrive": not when the line's translation has the saved one and not the typed one
 */
export function takesGuessedMeaning(context: WordContext, meaning: string): boolean {
  const { definition, translation } = context;
  if (!translation || !definition) return true;
  const has = (text: string) => !!findDefinitionHighlight(translation, withWordForms([text]));
  return has(meaning) || !has(definition);
}

export const shownGuess = (sense: GuessSense) => shownDefinition(sense.answer, sense.partOfSpeech);

/**
 * What the "Type the meaning" box starts with (LYR-503): a French word itself, since many are nearly the
 * English one (passion, mystère), without its accents, to edit or clear with the box's button (LYR-537). Other
 * languages start empty
 */
export function meaningPrefill(entry: Pick<WordEntry, 'word' | 'language'>): string {
  return prefillsTypedMeaning(entry.language) ? withoutTones(entry.word) : '';
}

/** The text without its accents and tone marks (aliénée → alienee, đỏ → do) */
export const withoutTones = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC');
