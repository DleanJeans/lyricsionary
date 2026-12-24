/**
 * What a lyric line looked up about its words as it was drawn, e.g. which saved word "Haus" is or
 * whether "la" is ignored, so a change to the saved or ignored words redraws only the lines whose
 * answers changed instead of every line of the song
 */
export type WordLookups = {
  /** The saved word a lyric word stands for */
  saved: (word: string) => unknown;
  /** The saved word spelled exactly so */
  entry: (word: string) => unknown;
  ignored: (word: string) => boolean;
  /** On the known list: known at 100% without being a saved word (knownList.ts) */
  listed: (word: string) => boolean;
  /** The saved word a fill-in-the-lyrics gap hides */
  gap: (word: string) => unknown;
  /** How an unsaved German compound splits */
  compound: (word: string) => unknown;
  /** The saved phrases whose words sit apart, e.g. hört … auf */
  splits: () => readonly string[];
};

type Kind = keyof WordLookups;
/** Each lookup a line made, by kind and word, with its answer */
export type LineLookupNotes = Map<string, { kind: Kind; word: string; answer: unknown }>;

/**
 * Lookups that answer each word once: a page asks for the same words over and over, as it's drawn and as its
 * lines are checked after a word changes. A change to the words makes new lookups
 */
export function keptLookups(lookups: WordLookups): WordLookups {
  const kept = <A>(ask: (word: string) => A) => {
    const answers = new Map<string, A>();
    return (word: string): A => {
      const known = answers.get(word);
      if (known !== undefined || answers.has(word)) return known as A;
      const answer = ask(word);
      answers.set(word, answer);
      return answer;
    };
  };
  return {
    saved: kept(lookups.saved),
    entry: kept(lookups.entry),
    ignored: kept(lookups.ignored),
    listed: kept(lookups.listed),
    // Whether a word is a gap to fill in depends on the time too
    gap: lookups.gap,
    compound: kept(lookups.compound),
    splits: lookups.splits,
  };
}

/** Lookups that note down each answer in `notes`, answering the same as `lookups` */
export function noteLookups(lookups: WordLookups, notes: LineLookupNotes): WordLookups {
  const noted = <K extends Kind>(kind: K) => (word = '') => {
    const answer = (lookups[kind] as (word: string) => unknown)(word);
    notes.set(`${kind}\u0000${word}`, { kind, word, answer });
    return answer;
  };
  return {
    saved: noted('saved'),
    entry: noted('entry'),
    ignored: noted('ignored') as (word: string) => boolean,
    listed: noted('listed') as (word: string) => boolean,
    gap: noted('gap'),
    compound: noted('compound'),
    splits: noted('splits') as () => readonly string[],
  };
}

const sameAnswer = (a: unknown, b: unknown) =>
  a === b || (Array.isArray(a) && Array.isArray(b) && JSON.stringify(a) === JSON.stringify(b));

/** Whether every lookup noted down still gets the same answer, so the line would look the same */
export function sameLookups(lookups: WordLookups, notes: LineLookupNotes): boolean {
  for (const { kind, word, answer } of notes.values()) {
    if (!sameAnswer((lookups[kind] as (word: string) => unknown)(word), answer)) return false;
  }
  return true;
}

/** What Learn's lines show of the tapped word and the words being looked up */
export interface LineSelection {
  word: string | null;
  lineIndex: number | null;
  occurrence: number;
  /** `lineIndex:occurrence:word` of each word being looked up */
  loading: ReadonlySet<string>;
  /** The word whose meaning is kept off the lines while its card asks to guess it */
  hidden?: string | null;
}

// Letters and digits only, so a word is found in a line however it's written there (J’ai, b-b-baby)
const lettersOf = (text: string) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * The lines a change of the tapped word or the words being looked up draws differently: the old and new
 * selected lines, the lines with the old or new word in them (every one of its spots is highlighted) and
 * the lines of words starting or ending a lookup (a drag lights its words by itself, utils/wordPicks). Every line was drawn
 * again for each tap before, three times for a word not saved yet. `textsOf` gives a line's texts (its
 * lyric, and its romanization where it's drawn too).
 */
export function selectionChangedLines(prev: LineSelection, next: LineSelection, lineCount: number, textsOf: (lineIndex: number) => string[]): Set<number> {
  const changed = new Set<number>();
  const add = (i: number | null | undefined) => {
    if (i !== null && i !== undefined && i >= 0 && i < lineCount) changed.add(i);
  };
  if (prev.word !== next.word || prev.lineIndex !== next.lineIndex || prev.occurrence !== next.occurrence) {
    add(prev.lineIndex);
    add(next.lineIndex);
  }
  if (prev.word !== next.word || (prev.hidden ?? null) !== (next.hidden ?? null)) {
    const words = [prev.word, next.word, prev.hidden, next.hidden].map((w) => (w ? lettersOf(w) : '')).filter(Boolean);
    if (words.length) {
      for (let i = 0; i < lineCount; i++) {
        if (changed.has(i)) continue;
        if (textsOf(i).some((text) => {
          const letters = lettersOf(text);
          return words.some((w) => letters.includes(w));
        })) changed.add(i);
      }
    }
  }
  if (prev.loading !== next.loading) {
    for (const [a, b] of [[prev.loading, next.loading], [next.loading, prev.loading]] as const) {
      for (const key of a) {
        if (b.has(key)) continue;
        const line = Number(key.slice(0, key.indexOf(':')));
        if (Number.isInteger(line)) add(line);
      }
    }
  }
  return changed;
}

/** Whether a word is in a line, however it's written there (a superset: "la" is in "là-bas" too) */
export const lineHasWord = (text: string, word: string): boolean => {
  const letters = lettersOf(word);
  return !!letters && lettersOf(text).includes(letters);
};
