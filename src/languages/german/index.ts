import { hasLanguage } from '..';

// German's rules, each in its own file here:
// - compounds.ts: splitting compounds into their words (Liebesbrief -> Liebe + Brief)
// - clipped.ts: words clipped in lyrics (hab', erklär'n, geht's) and their full forms
// - separableVerbs.ts: verbs whose particle sits apart (hört … auf -> aufhören)
// - ipa.ts: IPA put together for forms Wiktionary gives none (gewartet, Tage, kauf')
// - spelling.ts: Swiss ss spellings looked up as ß (heiss -> heiß)
// - nouns.ts: nouns are written with a capital, so a typed answer must start with one, and a lowercase
//   one suggests its capitalized form (traum -> Traum)

/** Whether any of a song's (or a word's) languages is German, as a name or code */
export function isGermanLanguage(languages?: readonly (string | null | undefined)[] | null): boolean {
  return hasLanguage(languages, 'German');
}
