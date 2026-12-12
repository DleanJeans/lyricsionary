import { accentedAlphabet } from '../utils/regex';

// French words whose apostrophe is part of the word rather than an elision
const APOSTROPHE_WORDS = new Set(["aujourd'hui", "prud'homme", "presqu'île", "presqu'ile", "entr'acte"]);

/** Whether a lowercased word's apostrophe is part of the word, e.g. aujourd'hui */
export const isFrenchApostropheWord = (lower: string) => APOSTROPHE_WORDS.has(lower);

// Colloquial French words written with an apostrophe where a vowel is dropped, not an elision of a short word
// before another one: d'jà is déjà, so it stays whole, saved as written and looked up as its full form
const FRENCH_CLIPPED_WORDS: Record<string, string[]> = {
  "d'jà": ['déjà'],
  "d'puis": ['depuis'],
  "d'vant": ['devant'],
  "d'main": ['demain'],
  "d'mande": ['demande'],
  "d'mander": ['demander'],
  "p'tit": ['petit'],
  "p'tite": ['petite'],
  "p'tits": ['petits'],
  "p'tites": ['petites'],
  "p'têtre": ['peut-être'],
  "p't'être": ['peut-être'],
  "s'maine": ['semaine'],
};

export const normalizeClipped = (word: string) => word.toLowerCase().replace(/[\u2018\u2019\u2032\u02BC`\u00B4]/g, "'");

// Short words that elide before another word, so they can have a consonant after the apostrophe: m'veut, j'te
const ELIDING_CLITICS = new Set(['j', 't', 'm', 's', 'n', 'c', 'l', 'd', 'qu', 'jusqu', 'lorsqu', 'puisqu', 'quoiqu']);

/**
 * A word with one apostrophe where a mute vowel was dropped inside the word, not an elision before another word:
 * lend'main (lendemain), r'garde (regarde), d'jà (déjà). An elision is followed by a vowel or h (l'amour), and
 * a short clitic can take a consonant word (m'veut, j'te), so neither is clipped.
 */
export function isClippedWord(word: string): boolean {
  if (!word) return false;
  const lower = normalizeClipped(word);
  if (FRENCH_CLIPPED_WORDS[lower]) return true;
  const match = lower.match(new RegExp(`^([${accentedAlphabet}]+)'([${accentedAlphabet}]+)$`));
  if (!match || ELIDING_CLITICS.has(match[1])) return false;
  return !/^[aeiouyàâäéèêëîïôöùûüœæh]/.test(match[2]);
}

/** Full forms to look a clipped French word like d'jà up as when Wiktionary has no page for it, e.g. déjà; else empty */
export function frenchFullForms(word: string): string[] {
  const lower = normalizeClipped(word);
  if (FRENCH_CLIPPED_WORDS[lower]) return FRENCH_CLIPPED_WORDS[lower];
  if (!isClippedWord(word)) return [];
  // The apostrophe stands for a dropped e: lend'main -> lendemain, r'garde -> regarde, d'jà -> déjà
  return ['e', 'é', 'è'].map((vowel) => lower.replace("'", vowel));
}

// Endings a French inflection adds without changing how the word sounds. Plurals of
// nouns often have no IPA on Wiktionary (rires, pleurs, regards, choux, nuits) though they sound like
// the singular; verb forms like parlent (parle) and adjective forms usually have their own.
export const FRENCH_SILENT_ENDINGS: [ending: string, replacement: string][] = [
  ['ent', 'e'],
  ['s', ''],
  ['x', ''],
];

/**
 * The meanings above an elided French word in reading order. The reflexive s' comes before the verb in French but
 * after it in English, so s'oublier reads "lose yourself", not "yourself lose". `parts` are the elision parts
 * (s', oublier) and `meanings` the meaning of each, in the same order.
 */
export function orderElisionMeanings(parts: string[], meanings: string[]): string[] {
  if (parts.length !== 2 || meanings.length !== 2) return meanings;
  if (normalizeClipped(parts[0]) !== "s'") return meanings;
  return [meanings[1], meanings[0]];
}
