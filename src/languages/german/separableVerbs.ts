import { cleanLyricWord } from '../../utils/cleanLyrics';
import { SPLIT_GAP } from '../../utils/splitPhrases';

// German separable verb particles, e.g. auf in "hört … auf" (aufhören)
const GERMAN_PARTICLES = new Set([
  'ab', 'an', 'auf', 'aus', 'bei', 'ein', 'fest', 'fort', 'her', 'heraus', 'herein', 'herum', 'hin', 'hinaus',
  'hinein', 'los', 'mit', 'nach', 'vor', 'voran', 'vorbei', 'weg', 'weiter', 'zu', 'zurück', 'zusammen', 'dazu',
  'hoch', 'runter', 'rein', 'raus', 'um', 'durch', 'nieder', 'wieder', 'kennen', 'statt', 'teil', 'frei',
]);
// Words that join clauses without taking the verb's place, e.g. und in "und dann hört er auf"
const GERMAN_JOINERS = new Set(['und', 'aber', 'oder', 'denn', 'sondern', 'doch']);

/**
 * The separable verb a tapped German word could be part of: when it's the first or second word of its
 * clause (where a German verb goes) and the clause ends with a particle, e.g. hört in "Wann hört all
 * dieser Schmerz auf?" -> "hört … auf", or "Steh auf" with the particle right after it. `at` is the
 * tapped word's token.
 */
export function germanSeparableVerb(tokens: string[], at: number): { phrase: string; indices: number[] } | null {
  const word = cleanLyricWord(tokens[at] ?? '');
  if (!word || word.includes(' ') || GERMAN_PARTICLES.has(word.toLowerCase())) return null;
  const isWord = (i: number) => !!cleanLyricWord(tokens[i] ?? '');
  const endsClause = (i: number) => /[,;:.!?¿¡]/.test(tokens[i] ?? '');
  // The tapped word's place in its clause, not counting a joining word that starts it
  const before: string[] = [];
  for (let i = at - 1; i >= 0 && !endsClause(i); i--) if (isWord(i)) before.unshift(cleanLyricWord(tokens[i]).toLowerCase());
  if (before.length && GERMAN_JOINERS.has(before[0])) before.shift();
  const place = before.length;
  if (place > 1) return null;
  // The clause's last word, when it's a particle
  let last = -1;
  for (let i = at; i < tokens.length; i++) {
    if (isWord(i)) last = i;
    if (endsClause(i)) break;
  }
  if (last <= at) return null;
  const particle = cleanLyricWord(tokens[last]);
  if (!GERMAN_PARTICLES.has(particle.toLowerCase())) return null;
  const apart = tokens.slice(at + 1, last).some((_, i) => isWord(at + 1 + i));
  return { phrase: `${word}${apart ? SPLIT_GAP : ' '}${particle}`, indices: [at, last] };
}

/** Whether a word is a German separable verb particle, e.g. auf */
export const isGermanParticle = (word: string) => GERMAN_PARTICLES.has(word.toLowerCase());
