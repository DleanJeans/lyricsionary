// Spanish attaches object pronouns to verbs, e.g. dímelo (di + me + lo), and joins prepositions to
// articles, e.g. del (de + el). The word to look up, save and count is the verb or the preposition.

const SPANISH_PRONOUNS = ['me', 'te', 'se', 'lo', 'la', 'le', 'nos', 'os', 'los', 'las', 'les'];
// Imperatives too short to carry an accent, e.g. the di of dime
const SHORT_IMPERATIVES = new Set(['da', 'di', 'haz', 'ten', 'pon', 'sal', 'ven', 'sé', 'dé']);

/** Prepositions joined to an article, e.g. del (de + el) */
export const SPANISH_CONTRACTIONS: Record<string, string> = { del: 'de', al: 'a' };

const removeAcute = (text: string) => text.replace(/[áéíóú]/g, (c) => 'aeiou'['áéíóú'.indexOf(c)]);

/**
 * The verb of a Spanish verb with pronouns attached, e.g. di for dímelo, decir for decírtelo; else null.
 * An infinitive with one pronoun, like amarte, is only taken apart when `loose`, since parte and suerte
 * end the same way.
 */
export function getSpanishVerb(word: string, { loose = false } = {}): string | null {
  let verb = word.toLowerCase();
  let pronouns = 0;
  while (pronouns < 2) {
    const pronoun = [...SPANISH_PRONOUNS].sort((a, b) => b.length - a.length).find((p) => verb.endsWith(p) && verb.length > p.length + 1);
    if (!pronoun) break;
    verb = verb.slice(0, -pronoun.length);
    pronouns++;
  }
  if (pronouns === 0) return null;
  const isVerb =
    /(ando|iendo|yendo)$/.test(removeAcute(verb)) ||
    /[áéíóú]/.test(verb) ||
    SHORT_IMPERATIVES.has(verb) ||
    ((loose || pronouns === 2) && /(ar|er|ir|ír)$/.test(verb));
  if (!isVerb) return null;
  // The accent written to keep the stress, e.g. dí in dímelo, but not oír's own
  return /[aeo]ír$/.test(verb) ? verb : removeAcute(verb);
}
