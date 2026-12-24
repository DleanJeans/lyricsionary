import type { WordEntry } from '../types';
import { pickWordContext } from './meaningDisplay';
import { normalizePartOfSpeech, shownDefinition, type PartOfSpeech } from './partOfSpeech';
import { isSameEnglishWord, withWordForms } from './definitionHighlight';

/** The meaning a new word's card asks to guess (LYR-335), and its type */
export interface GuessSense {
  answer: string;
  partOfSpeech?: PartOfSpeech;
}

/** The meaning saved for the tapped line, otherwise any saved meaning; null with none to ask about */
export function guessSense(entry: WordEntry, line: string | null | undefined, occurrence?: number, songId?: string): GuessSense | null {
  const here = line ? pickWordContext(entry.contexts, songId, line, occurrence) : null;
  const context = here?.definition?.trim() ? here : entry.contexts?.find((c) => c.definition?.trim());
  if (context?.definition) return { answer: context.definition.trim(), partOfSpeech: normalizePartOfSpeech(context.partOfSpeech) };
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
 * Whether a typed guess is one of the word's meanings: any of them will do, on its own where one lists
 * several ("sinner; wrongdoer"), in any of its forms, ignoring case, accents and "to" or an article
 */
export function guessMatches(typed: string, meanings: string[]): boolean {
  const guess = plain(typed);
  if (!guess) return false;
  const given = meanings.filter((m) => !!m?.trim());
  const parts = given.flatMap((m) => m.replace(/\([^)]*\)/g, ' ').split(/[,;/]|\sor\s/)).map((p) => p.trim()).filter(Boolean);
  const listed = [...given, ...parts];
  // Forms of the meanings as written only: going on from a built one reads "sing" for "singe", by way of "singing"
  return listed.some((m) => sameButForm(guess, plain(m))) || withWordForms(listed).some((m) => plain(m) === guess);
}

export const shownGuess = (sense: GuessSense) => shownDefinition(sense.answer, sense.partOfSpeech);
