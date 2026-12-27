import type { SynonymPage, SynonymSense } from './synonymPages';

/**
 * The synonyms of a meaning's synonyms, and theirs (LYR-568). Followed blindly they leave the meaning after one step,
 * since the next word has other senses: weak → assailable → pregnable, tired → jaded → cynical. So of each synonym's
 * page only the senses that point back are followed: those listing the meaning itself, or two of the words found so
 * far. humiliate → demean (listing humiliate) → discredit (listing demean and disgrace) → dishonour, but not
 * debase → adulterate. It ends by itself where no sense points back.
 */

/** How many steps from the meaning, its own synonyms being the first */
const MAX_STEPS = 4;
/** Most synonyms' pages read for one sense of a meaning */
const MAX_PAGES = 12;
/** A longer synonym is an expression, whose page rarely has synonyms */
const MAX_WORDS = 3;

const lower = (word: string) => word.toLowerCase();
const hasPage = (word: string) => /^[\p{L}\p{M}'’ -]+$/u.test(word) && word.split(/\s+/).length <= MAX_WORDS;

export interface SynonymFamily {
  /** The synonyms beyond the sense's own, a list per step, the nearest first */
  deeper: string[][];
  /** Pages to read to go on, with how many steps away they are */
  missing: { word: string; step: number }[];
}

/**
 * What the pages read so far (`pageOf`) give for one sense of a meaning; `names` are the meaning's own spellings,
 * e.g. carried and carry. Always the same for the same pages, so the kept ones give it again without asking Wiktionary.
 */
export function synonymFamily(names: string[], sense: SynonymSense, pageOf: (word: string) => SynonymPage | undefined): SynonymFamily {
  const own = new Set(names.map(lower));
  const found = new Map<string, string>();
  const deeper: string[][] = [];
  const missing: SynonymFamily['missing'] = [];
  for (const word of sense.words) if (!own.has(lower(word))) found.set(lower(word), word);

  const pointsBack = (words: string[], from: string) => {
    let known = 0;
    for (const word of words) {
      const key = lower(word);
      if (own.has(key)) return true;
      if (key !== from && found.has(key)) known++;
    }
    return known >= 2;
  };

  // Senses not followed yet, tried again as more words are found
  let waiting: { from: string; words: string[] }[] = [];
  let reading = [...found.values()];
  let pages = 0;
  for (let step = 1; step < MAX_STEPS && reading.length; step++) {
    for (const word of reading) {
      if (pages >= MAX_PAGES) break;
      if (!hasPage(word)) continue;
      pages++;
      const page = pageOf(word);
      if (!page) missing.push({ word, step });
      else for (const s of page.senses) if (s.type === sense.type && !s.old) waiting.push({ from: lower(word), words: s.words });
    }
    const next: string[] = [];
    for (let again = true; again; ) {
      again = false;
      waiting = waiting.filter(({ from, words }) => {
        if (!pointsBack(words, from)) return true;
        for (const word of words) {
          if (own.has(lower(word)) || found.has(lower(word))) continue;
          found.set(lower(word), word);
          next.push(word);
          again = true;
        }
        return false;
      });
    }
    deeper.push(next);
    reading = next;
  }
  return { deeper, missing };
}
