import type { HighlightPart } from '../types';
import type { WiktionaryDefinition } from './wiktionary';

const WORD_CHAR = /[\p{L}\p{N}]/u;

// Curly apostrophes and quotes count as straight ones; same length, so indexes still line up.
function normalize(text: string): string {
  return text.toLowerCase().replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"');
}

// Stands for any words between two parts of a meaning, written as "(something)" or "..." between them,
// e.g. "keep (something) humming"
const GAP = '…';
const markGaps = (definition: string): string =>
  definition.replace(/([^\s,;/(.…])\s*(?:\([^)]*\)|\.{3}|…)\s*(?=[^\s,;/().…])/g, `$1 ${GAP} `);

// The whole definition first, then each part of a list like "to have; 've got".
function candidatesOf(definition: string): string[] {
  const whole = markGaps(definition).replace(/\([^)]*\)/g, ' ').trim();
  const parts = whole.split(/[,;/]/).map((part) => part.trim());
  return [whole, ...parts].filter(Boolean);
}

// Where a needle appears as whole words from position `from`, or -1.
// An edge that isn't a letter, like the apostrophe in "'ve got", can sit inside a word ("I've got"),
// and so can a contracted "n't", on either side: "n't" and "is" both match in "isn't".
function indexOfWhole(haystack: string, needle: string, from = 0): number {
  const checkBefore = WORD_CHAR.test(needle[0]) && !needle.startsWith("n't");
  const checkAfter = WORD_CHAR.test(needle[needle.length - 1]);
  let index = haystack.indexOf(needle, from);
  while (index >= 0) {
    const before = haystack[index - 1];
    const after = haystack[index + needle.length];
    const okBefore = !checkBefore || !before || !WORD_CHAR.test(before);
    const okAfter = !checkAfter || !after || !WORD_CHAR.test(after) || haystack.startsWith("n't", index + needle.length);
    if (okBefore && okAfter) return index;
    index = haystack.indexOf(needle, index + 1);
  }
  return -1;
}

// Contracted spellings of a word, as [before, word, after]: the word only matches between the two,
// e.g. "will" as the "wo" of "won't", "not" as the "not" of "cannot"
// A fourth item `true` highlights just the word's piece ("'d" of "I'd"), not the whole word around it.
// "'s" only counts after a pronoun-like word, so a possessive ("John's") isn't taken for "is".
const S_HOSTS = ['it', 'he', 'she', 'that', 'there', 'here', 'what', 'who', 'where', 'how', 'when', 'why', 'this'];
const CONTRACTIONS: Record<string, Array<[string, string, string] | [string, string, string, boolean]>> = {
  not: [['', "n't", ''], ['can', 'not', '']],
  can: [['', 'can', 'not']],
  will: [['', 'wo', "n't"], ['', "'ll", '']],
  am: [['', "'m", '']],
  are: [['', "'re", '']],
  have: [['', "'ve", '']],
  would: [['', "'d", '', true]],
  had: [['', "'d", '', true]],
  shall: [['', 'sha', "n't"], ['', "'ll", '', true]],
  is: S_HOSTS.map((host): [string, string, string, boolean] => [host, "'s", '', true]),
  has: S_HOSTS.map((host): [string, string, string, boolean] => [host, "'s", '', true]),
};

// The range of a needle as whole words from position `from`, also in its contracted spellings, e.g.
// "will" in "won't" or "I'll"; null when it isn't there.
function findWhole(haystack: string, needle: string, from = 0): [number, number] | null {
  const index = indexOfWhole(haystack, needle, from);
  if (index >= 0) {
    const range: [number, number] = [index, index + needle.length];
    // n't highlights its whole word (don't); a piece starting with an apostrophe ('s, 'll) stays just the piece
    return needle.startsWith("n't") ? wholeWordAround(haystack, range) : range;
  }
  for (const [before, word, after, pieceOnly] of CONTRACTIONS[needle] ?? []) {
    const contracted = indexOfWhole(haystack, before + word + after, Math.max(0, from - before.length));
    if (contracted >= 0 && pieceOnly) return [contracted + before.length, contracted + before.length + word.length];
    if (contracted >= 0) return wholeWordAround(haystack, [contracted, contracted + (before + word + after).length]);
  }
  return null;
}

// The range grown to the whole word it sits in, apostrophes included: "n't" in "don't" -> "don't"
function wholeWordAround(haystack: string, [start, end]: [number, number]): [number, number] {
  let from = start;
  let to = end;
  while (from > 0 && (WORD_CHAR.test(haystack[from - 1]) || (haystack[from - 1] === "'" && from > 1 && WORD_CHAR.test(haystack[from - 2])))) from--;
  while (to < haystack.length && (WORD_CHAR.test(haystack[to]) || (haystack[to] === "'" && WORD_CHAR.test(haystack[to + 1] ?? '')))) to++;
  return [from, to];
}

// Most words that can sit between the parts of a split phrase, e.g. "much" in "give much away"
const MAX_GAP_WORDS = 3;
// and where the meaning leaves room for them, e.g. "keeps the survivalist parts of us humming"
const MAX_MARKED_GAP_WORDS = 8;

// A multi-word needle split up by other words, e.g. "give away" in "give much away"; one range per word
function findSplitPhrase(haystack: string, needle: string): Array<[number, number]> | null {
  const words: string[] = [];
  const marked = new Set<number>(); // words the meaning leaves room before
  for (const word of needle.split(/\s+/)) {
    if (word === GAP) marked.add(words.length);
    else words.push(word);
  }
  if (words.length < 2) return null;
  // A contraction's range can start before the search position ("'ve" grows back to "you've"), so the
  // search moves on from where it was, not from the range, or it would find the same one forever
  let searchFrom = 0;
  for (let first = findWhole(haystack, words[0]); first; first = findWhole(haystack, words[0], searchFrom)) {
    searchFrom = Math.max(searchFrom, first[0]) + 1;
    const ranges: Array<[number, number]> = [first];
    for (const [index, word] of words.slice(1).entries()) {
      const maxGap = marked.has(index + 1) ? MAX_MARKED_GAP_WORDS : MAX_GAP_WORDS;
      const previousEnd = ranges[ranges.length - 1][1];
      let range = findWhole(haystack, word, previousEnd);
      if (!range) {
        // The same contraction can hold both words: "will not" in "won't"
        const last = ranges[ranges.length - 1];
        const again = findWhole(haystack, word, last[0]);
        if (again && again[0] === last[0] && again[1] === last[1]) range = again;
      }
      const gap = range ? haystack.slice(previousEnd, range[0]).trim() : '';
      if (!range || (gap && gap.split(/\s+/).length > maxGap) || /[.,;:!?]/.test(gap)) break;
      ranges.push(range);
    }
    if (ranges.length === words.length) {
      // Pieces of one contraction ("will not" in "won't") are one highlight
      return ranges.filter((range, i) => i === 0 || range[0] !== ranges[i - 1][0] || range[1] !== ranges[i - 1][1]);
    }
  }
  return null;
}

// Words whose place carries the meaning, so a phrase holding one isn't looked for back to front
const FIXED_ORDER = new Set(
  "a an the to of in on at up out off for with by from into over and or not no n't".split(' ')
);

// A two-word phrase the translation says back to front, e.g. "become stronger" in "the stronger they become"
function findReversedPhrase(haystack: string, needle: string): Array<[number, number]> | null {
  const words = needle.split(/\s+/);
  if (words.length !== 2 || words.includes(GAP) || words.some((word) => FIXED_ORDER.has(word))) return null;
  return findSplitPhrase(haystack, `${words[1]} ${words[0]}`);
}

// Finds the first definition that appears in the translation as whole words, as the ranges to
// highlight: one for a phrase in one piece, or one per word when other words split it up or, for two words,
// swap them.
// With `occurrence` (1-based), the one in the same place as the tapped word's, e.g. the second "the" for
// the second "die" of a line; nothing when the translation has fewer.
export function findDefinitionHighlight(text: string, definitions: string[], occurrence = 1): Array<[number, number]> | null {
  const haystack = normalize(text);
  for (const definition of definitions) {
    for (const candidate of candidatesOf(definition)) {
      const needle = normalize(candidate);
      const range = findWhole(haystack, needle);
      if (range) {
        if (occurrence > 1) {
          let found = range;
          let count = 1;
          let searchFrom = range[0] + 1;
          for (let next = findWhole(haystack, needle, searchFrom); next && count < occurrence; next = findWhole(haystack, needle, searchFrom)) {
            searchFrom = Math.max(searchFrom, next[0]) + 1;
            // The same contracted word found again from inside it isn't another occurrence
            if (next[0] === found[0] && next[1] === found[1]) continue;
            found = next;
            count++;
          }
          // Fewer matches than occurrences: this repeat has no word of its own, so it matches nothing
          if (count === occurrence) return [found];
          continue;
        }
        return [range];
      }
    }
  }
  for (const find of [findSplitPhrase, findReversedPhrase]) {
    for (const definition of definitions) {
      for (const candidate of candidatesOf(definition)) {
        const ranges = find(haystack, normalize(candidate));
        if (ranges) return ranges;
      }
    }
  }
  return null;
}

// The definition picked at position `at` of the translation, e.g. the second "the" of
// "The sun ... in the moment"; null when the translation no longer has it there.
export function findDefinitionHighlightAt(text: string, definition: string, at: number): Array<[number, number]> | null {
  const needle = normalize(definition.trim());
  if (!needle || at < 0) return null;
  return indexOfWhole(normalize(text), needle, at) === at ? [[at, at + needle.length]] : null;
}

// Each picked part where it was picked, or, once the translation has changed, the parts found again in order
function findParts(text: string, parts: HighlightPart[], start: number): Array<[number, number]> | null {
  const inText = parts.filter((part) => part.at >= start && part.at < start + text.length);
  const placed = inText.map((part) => findDefinitionHighlightAt(text, part.text, part.at - start)?.[0]);
  if (inText.length === parts.length && placed.every(Boolean)) return placed as Array<[number, number]>;
  const haystack = normalize(text);
  const found: Array<[number, number]> = [];
  for (const part of parts) {
    const needle = normalize(part.text.trim());
    const at = needle ? indexOfWhole(haystack, needle, found.length ? found[found.length - 1][1] : 0) : -1;
    if (at < 0) return null;
    found.push([at, at + needle.length]);
  }
  return found.length ? found : null;
}

// The words the user picked in the translation, where they picked them (WordContext.highlight, or the
// meaning at WordContext.definitionAt; offsets into the line's translations joined by newlines); `start`
// is where the text sits in that join. Null for data without a place, or when the text has changed.
export function findPickedHighlight(
  text: string,
  pick: { definition?: string; definitionAt?: number; highlight?: HighlightPart[] } | null | undefined,
  start = 0
): Array<[number, number]> | null {
  if (pick?.highlight?.length) return findParts(text, pick.highlight, start);
  if (!pick?.definition || pick.definitionAt === undefined) return null;
  return findDefinitionHighlightAt(text, pick.definition, pick.definitionAt - start);
}

// Every place the whole definition appears in the translation, for stepping a pick to its next match.
export function findDefinitionOccurrences(text: string, definition: string): number[] {
  const needle = normalize(definition.trim());
  if (!needle) return [];
  const haystack = normalize(text);
  const found: number[] = [];
  for (let at = indexOfWhole(haystack, needle); at >= 0; at = indexOfWhole(haystack, needle, at + 1)) found.push(at);
  return found;
}

// Highlights for several words at once, like the parts of a split compound: each word's first
// matching definition, with overlaps merged and ranges only spaces apart joined into one,
// e.g. Liebe "love" + Brief "letter" -> one highlight over "love letter".
export function findDefinitionHighlights(text: string, definitionGroups: string[][], occurrence = 1): Array<[number, number]> | null {
  const ranges = definitionGroups
    .flatMap((definitions) => findDefinitionHighlight(text, definitions, occurrence) ?? [])
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && (start <= last[1] || !text.slice(last[1], start).trim())) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged.length ? merged : null;
}

// Verb definitions match without their "to", e.g. "to free; to rescue" as "free; rescue"
function withoutInfinitiveTo(definition: string): string {
  return definition.replace(/(^|[,;/]\s*)to\s+/gi, '$1');
}

// Longer verbs stressed on their last syllable, which double like short ones: control -> controlling
const DOUBLES_LAST = /^(?:abet|abhor|acquit|admit|annul|begin|commit|compel|concur|confer|control|defer|deter|dispel|distil|emit|enrol|equip|excel|expel|extol|forget|fulfil|incur|infer|instil|occur|omit|outrun|outwit|patrol|permit|prefer|propel|quit|rebel|recur|refer|regret|remit|repel|rerun|reset|submit|transfer|transmit|unwrap|unzip|upset)$/;

// One short vowel then one consonant doubles it (run, stop, sit), but not w, x or y (show, fix, play)
const doublesLast = (word: string) => /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(word) || DOUBLES_LAST.test(word);

// English -ing form of a verb: talk -> talking, make -> making, die -> dying, run -> running
export function toGerund(verb: string): string {
  const word = verb.toLowerCase();
  if (word.endsWith('ie')) return `${verb.slice(0, -2)}ying`;
  if (/[^aeiouy]e$/.test(word) && word !== 'be') return `${verb.slice(0, -1)}ing`;
  if (doublesLast(word)) return `${verb}${verb.slice(-1)}ing`;
  return `${verb}ing`;
}

// Irregular English past tense and past participle forms of common verbs
const IRREGULAR_PAST: Record<string, string[]> = {
  be: ['was', 'were', 'been'], have: ['had'], do: ['did', 'done'], go: ['went', 'gone'],
  say: ['said'], make: ['made'], get: ['got', 'gotten'], know: ['knew', 'known'],
  think: ['thought'], take: ['took', 'taken'], see: ['saw', 'seen'], come: ['came', 'come'],
  give: ['gave', 'given'], find: ['found'], tell: ['told'], feel: ['felt'], leave: ['left'],
  keep: ['kept'], let: ['let'], begin: ['began', 'begun'], hold: ['held'], bring: ['brought'],
  write: ['wrote', 'written'], stand: ['stood'], understand: ['understood'], lose: ['lost'],
  pay: ['paid'], meet: ['met'], run: ['ran', 'run'], sit: ['sat'], speak: ['spoke', 'spoken'],
  lie: ['lay', 'lain'], lead: ['led'], grow: ['grew', 'grown'], fall: ['fell', 'fallen'],
  break: ['broke', 'broken'], forget: ['forgot', 'forgotten'], forgive: ['forgave', 'forgiven'],
  sleep: ['slept'], sing: ['sang', 'sung'], fly: ['flew', 'flown'], fight: ['fought'],
  hear: ['heard'], hide: ['hid', 'hidden'], buy: ['bought'], catch: ['caught'], teach: ['taught'],
  seek: ['sought'], build: ['built'], send: ['sent'], spend: ['spent'], win: ['won'],
  wake: ['woke', 'woken'], wear: ['wore', 'worn'], burn: ['burnt', 'burned'], dream: ['dreamt', 'dreamed'],
  shine: ['shone'], drink: ['drank', 'drunk'], eat: ['ate', 'eaten'], drive: ['drove', 'driven'],
  ride: ['rode', 'ridden'], rise: ['rose', 'risen'], choose: ['chose', 'chosen'], steal: ['stole', 'stolen'],
  swim: ['swam', 'swum'], throw: ['threw', 'thrown'], blow: ['blew', 'blown'], draw: ['drew', 'drawn'],
  shake: ['shook', 'shaken'], bite: ['bit', 'bitten'], freeze: ['froze', 'frozen'], hang: ['hung'],
  shoot: ['shot'], bleed: ['bled'], feed: ['fed'], hurt: ['hurt'], cut: ['cut'], put: ['put'],
  set: ['set'], shut: ['shut'], quit: ['quit'], read: ['read'], mean: ['meant'], sell: ['sold'],
  stick: ['stuck'], strike: ['struck'], swear: ['swore', 'sworn'], tear: ['tore', 'torn'],
  become: ['became', 'become'], light: ['lit'], slide: ['slid'], spin: ['spun'], dig: ['dug'],
};

// English past tense forms of a verb: love -> loved, cry -> cried, stop -> stopped, go -> went, gone
export function toPast(verb: string): string[] {
  const word = verb.toLowerCase();
  const irregular = IRREGULAR_PAST[word];
  if (irregular) return irregular;
  if (word.endsWith('e')) return [`${verb}d`];
  if (/[^aeiou]y$/.test(word)) return [`${verb.slice(0, -1)}ied`];
  if (doublesLast(word)) return [`${verb}${verb.slice(-1)}ed`];
  return [`${verb}ed`];
}

// English plural of a noun: worry -> worries, kiss -> kisses, day -> days, dream -> dreams
export function toPlural(noun: string): string {
  const word = noun.toLowerCase();
  if (/[^aeiou]y$/.test(word)) return `${noun.slice(0, -1)}ies`;
  if (/(?:s|x|z|ch|sh)$/.test(word)) return `${noun}es`;
  return `${noun}s`;
}

// English third person singular of a verb: turn -> turns, cry -> cries, go -> goes, have -> has, be -> is
export function toThirdPerson(verb: string): string {
  const word = verb.toLowerCase();
  if (word === 'be') return 'is';
  if (word === 'have') return 'has';
  if (/[^aeiou]y$/.test(word)) return `${verb.slice(0, -1)}ies`;
  if (/(?:s|x|z|ch|sh|o)$/.test(word)) return `${verb}es`;
  return `${verb}s`;
}

// Short verbs that take endings like longer ones; other two-letter stems are only chance ("his" isn't "hi")
const SHORT_VERBS = ['be', 'do', 'go'];

// The words an English word can be a form of, itself included: "permeates" -> "permeate", "carried" -> "carry",
// "gave" -> "give". A guess at the stem only counts when its forms spell the word again.
function baseForms(word: string): string[] {
  const stems = [1, 2, 3, 4].map((cut) => word.slice(0, -cut));
  const guesses = [...stems, ...stems.map((stem) => `${stem}e`), `${stems[2]}y`, `${stems[2]}ie`, ...Object.keys(IRREGULAR_PAST)];
  // "feed" and "bleed" are words of their own, not the past of "fee" and "blee"
  const past = (base: string) => (word in IRREGULAR_PAST && !(base in IRREGULAR_PAST) ? [] : toPast(base));
  return [
    word,
    ...guesses.filter(
      (base) =>
        (base.length > 2 || SHORT_VERBS.includes(base)) &&
        [toThirdPerson(base), toPlural(base), toGerund(base), ...past(base)].includes(word)
    ),
  ];
}

// Whether two English words are forms of one word, e.g. "permeate" and "permeates", "gave" and "giving"
export function isSameEnglishWord(a: string, b: string): boolean {
  const bases = baseForms(b);
  return baseForms(a).some((base) => bases.includes(base));
}

// Each meaning in a list like "to give up; to quit (a job)", without parentheticals or "to"
function partsOf(definition: string): string[] {
  return markGaps(definition)
    .split(/[,;/]/)
    .map((part) => withoutInfinitiveTo(part.replace(/\([^)]*\)/g, ' ').trim()))
    .filter(Boolean);
}

// Each verb as its -ing form, e.g. "to give up; to quit" -> "giving up", "quitting"
function gerundsOf(definition: string): string[] {
  return partsOf(definition).map((part) => part.replace(/^\S+/, toGerund));
}

// Each noun as its plural, e.g. "worry; tax adviser" -> "worries", "tax advisers"
function pluralsOf(definition: string): string[] {
  return partsOf(definition).map((part) => part.replace(/\S+$/, toPlural));
}

// Each verb's third person, e.g. "to turn; to give up" -> "turns", "gives up". Only for words known to be
// verbs: the same spelling is a noun's plural ("worries").
function thirdPersonsOf(definition: string): string[] {
  return partsOf(definition).map((part) => part.replace(/^\S+/, toThirdPerson));
}

// Each verb in the future, e.g. "to turn; to give up" -> "will turn", "will give up"
function futuresOf(definition: string): string[] {
  return partsOf(definition).map((part) => `will ${part}`);
}

// Each verb's past forms, e.g. "to give up; to cry" -> "gave up", "given up", "cried". Not the third
// person ("cries"), which reads the same as a noun's plural ("All my worries").
function pastFormsOf(definition: string): string[] {
  return partsOf(definition).flatMap((part) => {
    const [verb] = part.split(/\s/);
    return toPast(verb).map((form) => form + part.slice(verb.length));
  });
}

// Words that only look like a form of a shorter one
const NOT_INFLECTED = new Set(['news', 'evening', 'herring', 'inning']);

// Every form of a one-word meaning's stem, as noun or verb: the noun "tries" also as "try", "tried" and
// "trying". A translation can turn the noun into a verb, or the other way round.
function relativesOf(definition: string): string[] {
  return partsOf(definition)
    .filter((part) => !/\s/.test(part))
    .flatMap((part) => {
      const word = normalize(part);
      const bases = NOT_INFLECTED.has(word) ? [word] : baseForms(word);
      return bases.flatMap((base) => [base, toThirdPerson(base), toGerund(base), ...toPast(base)]);
    });
}

// Definitions plus the forms they take in a translation, for highlighting saved definitions: a verb
// "to love" also as "love", "loving" and "loved", anything else also as a plural, e.g. "worries" for
// "worry". A meaning saved without its "to" ("impress") may be a verb too, so it also gets its -ing form
// ("impressing"). A one-word meaning also takes its stem's other forms, e.g. "tried" for "tries".
// The definitions themselves still match first.
export function withWordForms(definitions: string[]): string[] {
  const forms = definitions.flatMap((definition) =>
    /^to\s/i.test(definition.trim())
      ? [...futuresOf(definition), withoutInfinitiveTo(definition), ...gerundsOf(definition), ...pastFormsOf(definition), ...thirdPersonsOf(definition)]
      // Room for words inside it makes it a verb, so "keep (something) humming" also reads "keeps", "kept"
      : markGaps(definition).includes(GAP)
      ? [...thirdPersonsOf(definition), ...gerundsOf(definition), ...pastFormsOf(definition), ...futuresOf(definition)]
      : [...pluralsOf(definition), ...gerundsOf(definition)]
  );
  // Last, so that a closer form wins
  return [...new Set([...definitions, ...forms, ...definitions.flatMap(relativesOf)])];
}

// Of a word's saved meanings, the one a line's translation has, also in another form, e.g. "truck" in
// "three trucks". The longest match wins; nothing when none is there, so no meaning is guessed.
export function matchSavedMeaning<T extends { definition?: string }>(saved: T[], translation?: string): T | undefined {
  if (!translation) return undefined;
  let best: T | undefined;
  let length = 0;
  for (const context of saved) {
    const definition = context.definition?.trim();
    if (!definition) continue;
    for (const [start, end] of findDefinitionHighlight(translation, withWordForms([definition])) ?? []) {
      if (end - start > length) [best, length] = [context, end - start];
    }
  }
  return best;
}

// Where the translation says a word: any of its meanings, in any form, else a synonym of one (LYR-561)
export function findMeaningHighlight(text: string, meanings: string[], synonyms: { text: string }[] = []): Array<[number, number]> | null {
  return (
    (meanings.length ? findDefinitionHighlight(text, withWordForms(meanings)) : null) ??
    (synonyms.length ? findDefinitionHighlight(text, withWordForms(synonyms.map((s) => s.text))) : null)
  );
}

// The definition to fill in by itself: the first that appears in the translation, else a synonym of one that
// does (`synonyms`, LYR-561, the direct ones before those found by following them, LYR-568), or else the only one.
// A verb that only matches without its "to" is filled in without it, e.g. "free" for "Free me",
// or as its -ing form, e.g. "talking" for "He's talking", or a past form, e.g. "loved" for
// "I loved you" or "gave up" for "She gave up". A noun can match as its plural, e.g.
// Sorgen's "worry" fills in "worries".
export function pickDefinition(definitions: WiktionaryDefinition[], translation?: string, synonyms: { text: string; partOfSpeech: string; deeper?: true }[] = []): string | null {
  const unique = [...new Map(definitions.filter((d) => d.text).map((d) => [d.text, d])).values()];
  return definitionFound(unique, translation, synonyms) ?? (unique.length === 1 ? unique[0].text : null);
}

// pickDefinition's match alone: null when the translation has none of them, however few there are
export function definitionFound(definitions: { text: string; partOfSpeech: string }[], translation?: string, synonyms: { text: string; partOfSpeech: string; deeper?: true }[] = []): string | null {
  if (!translation) return null;
  return definitionIn(definitions, translation) ??
    definitionIn(synonyms.filter((s) => !s.deeper), translation) ??
    definitionIn(synonyms.filter((s) => s.deeper), translation);
}

// The first of the definitions the translation has, in the form it has it
function definitionIn(unique: { text: string; partOfSpeech: string }[], translation: string): string | null {
  // Of the meanings found as they are, the one covering the most text: "not" (don't) over "n't"
  let longest: { text: string; length: number } | null = null;
  for (const { text } of unique) {
    const ranges = findDefinitionHighlight(translation, [text]);
    const length = ranges ? Math.max(...ranges.map(([start, end]) => end - start)) : 0;
    if (ranges && (!longest || length > longest.length)) longest = { text, length };
  }
  if (longest) {
    // A verb after will is filled in with it: "will turn"
    const verb = unique.find((d) => d.text === longest!.text && d.partOfSpeech.toLowerCase() === 'verb');
    const future = verb && futuresOf(verb.text).find((f) => findDefinitionHighlight(translation, [f]));
    if (future) return future;
    // A contraction piece like "n't" is filled in as its whole word in the translation: "won't"
    const piece = normalize(longest.text.trim());
    const range = piece.startsWith("n't") || piece.startsWith("'") ? findDefinitionHighlight(translation, [longest.text]) : null;
    return range?.length === 1 ? translation.slice(range[0][0], range[0][1]) : longest.text;
  }
  for (const { text, partOfSpeech } of unique) {
    if (findDefinitionHighlight(translation, [text])) return text;
    if (partOfSpeech.toLowerCase() === 'noun') {
      const plural = pluralsOf(text).find((p) => findDefinitionHighlight(translation, [p]));
      if (plural) return plural;
    }
    if (partOfSpeech.toLowerCase() !== 'verb') continue;
    const withoutTo = withoutInfinitiveTo(text);
    if (findDefinitionHighlight(translation, [withoutTo])) return withoutTo;
    const gerund = gerundsOf(text).find((g) => findDefinitionHighlight(translation, [g]));
    if (gerund) return gerund;
    const past = pastFormsOf(text).find((p) => findDefinitionHighlight(translation, [p]));
    if (past) return past;
    const third = thirdPersonsOf(text).find((t) => findDefinitionHighlight(translation, [t]));
    if (third) return third;
    const future = futuresOf(text).find((f) => findDefinitionHighlight(translation, [f]));
    if (future) return future;
  }
  // A Vietnamese noun made of a verb or adjective, e.g. "sự chạy" (running) in "Trẻ em thích chạy"
  for (const { text } of unique) {
    const bare = text.replace(/^(?:sự|việc|cuộc|lòng|tính|niềm|nỗi)\s+/i, '');
    if (bare !== text && findWhole(normalize(translation), normalize(bare))) return bare;
  }
  return null;
}
