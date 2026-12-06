import { cleanLyricWord } from './cleanLyrics';
import { isGermanLanguage } from './compoundWords';
import { getKoreanStem, isKoreanLanguage } from './koreanWords';
import { getRomanceBaseWord } from './romanceClitics';
import {
  accentedAlphabet,
  contractedPrefixRegex,
  germanCliticEsRegex,
  germanShortenedSuffixRegex,
  germanTrailingElisionRegex,
  hyphenatedPrefixRegex,
} from './regex';

/**
 * Transform a word into an array of transformed versions for word lookup.
 * Handles various French word patterns and transformations.
 *
 * @param word The word to transform
 * @param language Optional language hint for language-specific transformations
 * @returns Array of transformed word versions, or empty array if no transformations apply
 */
export function getWordTransforms(word: string, language?: string): string[] {
  if (!word || word.length === 0) return [];

  const transforms: string[] = [];

  // Handle capitalization
  if (isCapitalized(word)) {
    transforms.push(getLowercaseVersion(word));
  }

  // Handle German shortened words (e.g., "hab'n" -> "haben") instead of splitting at the apostrophe
  const expanded = getGermanExpandedForm(word, language);
  if (expanded) {
    transforms.push(expanded);
    if (isCapitalized(expanded)) {
      transforms.push(getLowercaseVersion(expanded));
    }
  } else if (hasContractedPrefix(word)) {
    // Handle contracted prefix (e.g., "j'aime" -> "j'", "aime")
    // Also handles double contractions (e.g., "qu'c'est" -> "qu'", "c'", "est")
    const parts = splitElisionParts(word) || splitContractedPrefix(word);
    if (parts.length >= 2) {
      transforms.push(parts[0].toLowerCase(), ...parts.slice(1));
    }
  }

  // A clipped word stays whole, with its split offered to look up too, e.g. "d'jà" -> "d'", "jà"
  // (not a German shortened word like hab'n, which is expanded above)
  if (!expanded && isClippedWord(word)) {
    const at = word.indexOf("'");
    if (at > 0 && at < word.length - 1) transforms.push(word.slice(0, at + 1).toLowerCase(), word.slice(at + 1));
  }

  // Handle hyphenated words with hyphens (e.g., "senti-mentale" -> "sentimentale")
  // Don't do this if word has an apostrophe (e.g., "qu'est-ce" should NOT become "qu'estce")
  if (hasHyphenInMiddle(word) && !word.includes("'")) {
    transforms.push(getWithoutHyphens(word));
  }

  // Handle hyphenated prefix (e.g., "mélan-mélanger" -> "mélanger")
  if (hasHyphenatedPrefix(word)) {
    transforms.push(getWithoutHyphenatedPrefix(word));
  }

  // A Korean word without its particles (e.g., "너를" -> "너")
  const koreanStem = language && isKoreanLanguage([language]) ? getKoreanStem(word, { loose: true }) : null;
  if (koreanStem) transforms.push(koreanStem);

  // A Spanish or Portuguese verb without its pronouns (e.g., "dímelo" -> "di", "amo-te" -> "amo")
  const romanceBase = language ? getRomanceBaseWord(word, [language], { loose: true }) : null;
  if (romanceBase) transforms.push(romanceBase);

  return transforms;
}

// Helper functions for checking word properties
export function isCapitalized(word: string): boolean {
  if (!word || word.length === 0) return false;
  const firstChar = word[0];
  // Don't treat fully uppercase words as "capitalized" (e.g., "RER", "USA")
  if (word === word.toUpperCase() && word.length > 1) return false;
  return firstChar === firstChar.toUpperCase() && firstChar !== firstChar.toLowerCase();
}

// French words whose apostrophe is part of the word rather than an elision
const APOSTROPHE_WORDS = new Set(["aujourd'hui", "prud'homme", "presqu'île", "presqu'ile", "entr'acte"]);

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

const normalizeClipped = (word: string) => word.toLowerCase().replace(/[\u2018\u2019\u2032\u02BC`\u00B4]/g, "'");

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

export function hasContractedPrefix(word: string): boolean {
  if (!word || word.length < 2) return false;
  const lower = normalizeClipped(word);
  return contractedPrefixRegex.test(word) && !APOSTROPHE_WORDS.has(lower) && !isClippedWord(word);
}

/** Full forms to look a clipped French word like d'jà up as when Wiktionary has no page for it, e.g. déjà; else empty */
export function frenchFullForms(word: string): string[] {
  const lower = normalizeClipped(word);
  if (FRENCH_CLIPPED_WORDS[lower]) return FRENCH_CLIPPED_WORDS[lower];
  if (!isClippedWord(word)) return [];
  // The apostrophe stands for a dropped e: lend'main -> lendemain, r'garde -> regarde, d'jà -> déjà
  return ['e', 'é', 'è'].map((vowel) => lower.replace("'", vowel));
}

/** The full forms of a clipped word in German (kauf' -> kaufe) or French (d'jà -> déjà); empty for any other language */
export function clippedFullForms(word: string, language?: string): string[] {
  if (!language) return [];
  if (isGermanLanguage([language])) return germanFullForms(word);
  if (['french', 'fr'].includes(language.toLowerCase())) return frenchFullForms(word);
  return [];
}

export function hasHyphenatedPrefix(word: string): boolean {
  if (!word || word.length < 2) return false;
  return hyphenatedPrefixRegex.test(word);
}

export function hasHyphenInMiddle(word: string): boolean {
  if (!word || word.length < 3) return false;
  // Check if hyphen exists but not at the start (hyphenated prefix is handled separately)
  const hyphenIndex = word.indexOf('-');
  return hyphenIndex > 0 && hyphenIndex < word.length - 1 && !hasHyphenatedPrefix(word);
}

// Transformation functions

/**
 * Expand a German shortened word to its full form, or null if it isn't one.
 * - "hab'n" -> "haben", "befrei'n" -> "befreien", "unser'm" -> "unserem"
 * - "hab'" -> "habe" (only when the language is German, since French/Italian elide prefixes like "l'")
 * - "geht's" -> "geht", the word an "'s" (es) leans on (German only, since English uses it too)
 */
export function getGermanExpandedForm(word: string, language?: string): string | null {
  const suffixMatch = word.match(germanShortenedSuffixRegex);
  if (suffixMatch) {
    return `${suffixMatch[1]}e${suffixMatch[2]}`;
  }
  if (language && isGermanLanguage([language])) {
    if (germanTrailingElisionRegex.test(word)) return `${word.slice(0, -1)}e`;
    const clitic = word.match(germanCliticEsRegex);
    if (clitic) return clitic[1];
  }
  return null;
}

/**
 * Full forms to look a German word up as when Wiktionary has no entry for it as written, most likely
 * first: kaufe and kaufen for kauf', with its ending dropped, or finde for find, written without the -e
 * (finde -> /ˈfɪndə/, so find takes /fɪnt/). Empty for any other word.
 */
export function germanFullForms(word: string): string[] {
  // erklär'n -> erklären, geh‘n -> gehen, unser’m -> unserem
  const suffix = word.match(germanShortenedSuffixRegex);
  if (suffix) return [`${suffix[1]}e${suffix[2]}`];
  if (germanTrailingElisionRegex.test(word)) {
    const stem = word.slice(0, -1);
    return [`${stem}e`, `${stem}en`];
  }
  if (/^\p{L}{2,}$/u.test(word) && !/e$/i.test(word)) return [`${word}e`];
  return [];
}

export function getLowercaseVersion(word: string): string {
  return word.charAt(0).toLowerCase() + word.slice(1);
}

export function getWithoutContractedPrefix(word: string): string {
  if (hasContractedPrefix(word)) {
    const apostropheIndex = word.indexOf("'");
    if (apostropheIndex !== -1) {
      return word.slice(apostropheIndex + 1);
    }
  }
  return word;
}

export function splitElisionParts(word: string): string[] | null {
  if (!hasContractedPrefix(word)) return null;

  const parts: string[] = [];
  let remaining = word;

  while (remaining.length >= 2 && contractedPrefixRegex.test(remaining)) {
    // Find the apostrophe position to determine prefix length
    const apostropheIndex = remaining.indexOf("'");
    if (apostropheIndex === -1) break;

    const prefixLength = apostropheIndex + 1; // Include the apostrophe
    parts.push(remaining.slice(0, prefixLength));
    remaining = remaining.slice(prefixLength);
  }

  if (remaining.length > 0) {
    parts.push(remaining);
  }

  return parts.length > 1 ? parts : null;
}

/**
 * Split contracted prefix into parts.
 * Handles multiple contractions in a word.
 * Examples:
 * - "j'aime" -> ["j'", "aime"]
 * - "l'essence" -> ["l'", "essence"]
 * - "d'y" -> ["d'", "y"]
 * - "j't'aime" -> ["j'", "aime"] (skips intermediate contracted parts)
 * - "qu'est-ce" -> ["qu'", "est-ce"]
 * - "dell'umanità" -> ["dell'", "umanità"]
 * - "sull'arte" -> ["sull'", "arte"]
 */
export function splitContractedPrefix(word: string): string[] {
  if (!hasContractedPrefix(word)) {
    return [word];
  }

  const parts: string[] = [];

  // Find the apostrophe position to determine prefix length
  const apostropheIndex = word.indexOf("'");
  if (apostropheIndex === -1) {
    return [word];
  }

  const prefixLength = apostropheIndex + 1; // Include the apostrophe
  const prefix = word.slice(0, prefixLength);
  parts.push(prefix);

  let remaining = word.slice(prefixLength);

  // Check if remaining part also has a contracted prefix (e.g., "t'aime" in "j't'aime")
  // Skip it and just get the final base word
  while (remaining.length >= 2 && contractedPrefixRegex.test(remaining)) {
    const nextApostropheIndex = remaining.indexOf("'");
    if (nextApostropheIndex === -1) break;
    remaining = remaining.slice(nextApostropheIndex + 1);
  }

  if (remaining.length > 0) {
    parts.push(remaining);
  }

  return parts;
}

export function getWithoutHyphenatedPrefix(word: string): string {
  if (hasHyphenatedPrefix(word)) {
    const hyphenIndex = word.indexOf('-');
    return word.slice(hyphenIndex + 1); // Remove everything up to and including the hyphen
  }
  return word;
}

/**
 * Remove all hyphens from a word (e.g., "senti-mentale" -> "sentimentale")
 */
export function getWithoutHyphens(word: string): string {
  return word.replace(/-/g, '');
}

/** Whether a language (as a song or word language name or code) elides word starts, e.g. French j'ai, Italian dell'umanità */
export function isElidingLanguage(language?: string): boolean {
  return ['french', 'fr', 'italian', 'it'].includes((language || '').toLowerCase());
}

/**
 * The parts of an elided word, e.g. n'passe -> n' + passe, as spelled in the lyric's core (its text without edge
 * punctuation); null when the word isn't elided. Learn and the context lines both color and annotate each part.
 */
export function elisionDisplayParts(cleaned: string, core: string): { parts: string[]; display: string[] } | null {
  if (!cleaned || cleaned.includes(' ') || !hasContractedPrefix(cleaned)) return null;
  const parts = splitElisionParts(cleaned);
  if (!parts || parts.length < 2) return null;
  const display: string[] = [];
  let pos = 0;
  parts.forEach((part, pi) => {
    const end = pi === parts.length - 1 ? core.length : pos + part.length;
    display.push(core.slice(pos, end));
    pos = end;
  });
  return { parts, display };
}

/**
 * Splits the elided start off a word when the phrase after it is a word `isWord` accepts, so a phrase can begin
 * mid-word, e.g. ["j'aurai", " ", "l'air"] -> ["j'", "aurai l'air"] when "aurai l'air" is selected or saved.
 * Words that already group into a longer phrase whole, e.g. "j'aurai l'air", stay as they are.
 */
export function splitElidedPhraseStarts(tokens: string[], isWord: (word: string) => boolean, maxWords = 4): string[] {
  const isSpace = (token: string | undefined) => !!token && /^[^\S\n]+$/.test(token);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const cleaned = token.trim() ? cleanLyricWord(token) : '';
    const cut = token.search(/['’]/) + 1;
    if (!cleaned || cleaned.includes(' ') || cut <= 0 || cut >= token.length || !hasContractedPrefix(cleaned.replace(/’/g, "'"))) {
      out.push(token);
      continue;
    }
    let whole = false;
    let best = 0;
    for (let n = 1; n < maxWords && isSpace(tokens[i + 2 * n - 1]) && tokens[i + 2 * n]?.trim(); n++) {
      const tail = tokens.slice(i + 1, i + 2 * n + 1).join('');
      if (isWord(cleanLyricWord(token + tail))) whole = true;
      if (isWord(cleanLyricWord(token.slice(cut) + tail))) best = n;
    }
    if (whole || !best) {
      out.push(token);
      continue;
    }
    out.push(token.slice(0, cut), token.slice(cut) + tokens.slice(i + 1, i + 2 * best + 1).join(''));
    i += 2 * best;
  }
  return splitElidedPhraseEnds(out, isWord, maxWords);
}

/** The same for a phrase that ends after an elided start, e.g. ["pas", " ", "j'aurai"] -> ["pas j'", "aurai"] when "pas j'" is selected */
function splitElidedPhraseEnds(tokens: string[], isWord: (word: string) => boolean, maxWords: number): string[] {
  const isSpace = (token: string | undefined) => !!token && /^[^\S\n]+$/.test(token);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    let done = false;
    if (tokens[i].trim() && !tokens[i].includes(' ')) {
      for (let m = maxWords - 1; m >= 1 && !done; m--) {
        const last = tokens[i + 2 * m];
        const cut = last ? last.search(/['’]/) + 1 : 0;
        if (cut <= 0 || cut >= last.length || !hasContractedPrefix(cleanLyricWord(last).replace(/’/g, "'"))) continue;
        let spaced = true;
        for (let k = 1; k < 2 * m; k += 2) spaced = spaced && isSpace(tokens[i + k]);
        if (!spaced) continue;
        const head = tokens.slice(i, i + 2 * m).join('');
        if (isWord(cleanLyricWord(head + last)) || !isWord(cleanLyricWord(head + last.slice(0, cut)))) continue;
        out.push(head + last.slice(0, cut), last.slice(cut));
        i += 2 * m;
        done = true;
      }
    }
    if (!done) out.push(tokens[i]);
  }
  return out;
}
