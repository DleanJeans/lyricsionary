/**
 * The ellipsis between the parts of a phrase whose words sit apart in a line, e.g. "hört … auf" in
 * "Wann hört all dieser Schmerz auf?". Kept apart from splitPhrases.ts (which reads Wiktionary), so the
 * word store can use it
 */
export const SPLIT_GAP = ' … ';

/** A phrase whose words sit apart, e.g. "komm … vor", with them together: "komm vor"; any other word as it is */
export function phraseTogether(word: string): string {
  if (!word.includes(SPLIT_GAP)) return word;
  return word.split(SPLIT_GAP).map((part) => part.trim()).filter(Boolean).join(' ');
}
