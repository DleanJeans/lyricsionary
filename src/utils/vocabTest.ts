import { languageKey } from '../constants/languages';
import { shuffle } from './shuffle';

/**
 * A vocabulary size test: pages of words, each page 1,000 words further down a language's frequency list,
 * with a few made-up words mixed in. Tapping the known ones on each page gives how many of each band of
 * 1,000 are known, corrected for made-up words picked; the test stops once a page falls under half known.
 */

/** A language's words from most to least common, and made-up words that look like them */
export interface VocabList {
  words: string[];
  fakes: string[];
  source: string;
}

// The lists load when first asked for, not with the app
declare const require: (id: string) => Omit<VocabList, 'source'>;

// Each list: the 20,000 most common words in film and TV subtitles (hermitdave/FrequencyWords, OpenSubtitles
// 2018, CC BY-SA 4.0; Brazilian for Portuguese) that the language's dictionary has, so names and English drop
// out (English: the US and British ones); made-up words from a letter chain over the dictionary's words, none of them real. French:
// scripts/build-vocab-test-list.py; the rest: scripts/build-vocab-test-lists.py, with the LibreOffice Hunspell
// dictionaries (German nouns keep their capital). English goes on for 10,000 more, from written sources too
// (wordfreq) and with hyphenated words: scripts/extend-vocab-test-en.py
const SUBTITLES = 'FrequencyWords (OpenSubtitles 2018, CC BY-SA 4.0)';
const LISTS: Record<string, () => VocabList> = {
  english: () => ({ ...require('../data/vocabTest/en.json'), source: `${SUBTITLES}, and past 20,000 also wordfreq (CC BY-SA 4.0)` }),
  french: () => ({ ...require('../data/vocabTest/fr.json'), source: SUBTITLES }),
  german: () => ({ ...require('../data/vocabTest/de.json'), source: SUBTITLES }),
  italian: () => ({ ...require('../data/vocabTest/it.json'), source: SUBTITLES }),
  spanish: () => ({ ...require('../data/vocabTest/es.json'), source: SUBTITLES }),
  portuguese: () => ({ ...require('../data/vocabTest/pt.json'), source: SUBTITLES }),
  russian: () => ({ ...require('../data/vocabTest/ru.json'), source: SUBTITLES }),
};

/** Whether a language has a vocabulary test */
export const hasVocabTest = (language: string) => languageKey(language) in LISTS;

const loaded = new Map<string, VocabList>();
export function vocabList(language: string): VocabList | null {
  const key = languageKey(language);
  if (!LISTS[key]) return null;
  if (!loaded.has(key)) loaded.set(key, LISTS[key]());
  return loaded.get(key)!;
}

// Each list's words by spelling, with their place on it, made when first asked for
const ranks = new Map<string, Map<string, number>>();
// Lower case (German nouns are capitalized on the list), and Russian ё as е, as subtitles write it
const rankKey = (word: string) => word.trim().toLocaleLowerCase().replace(/’/g, "'").replace(/ё/g, 'е');

/**
 * Where a saved word sits on its language's frequency list, from 0 (the most common), going by the best
 * placed of its spelling and the forms merged into it (veux, voulez for vouloir). None when the language
 * has no list or the word isn't on it. Review's "Most common" puts the lowest first.
 */
export function frequencyRank(entry: { word: string; language: string; forms?: string[] }): number | undefined {
  const list = vocabList(entry.language);
  if (!list) return undefined;
  const key = languageKey(entry.language);
  let byWord = ranks.get(key);
  if (!byWord) {
    byWord = new Map();
    list.words.forEach((w, i) => { if (!byWord!.has(rankKey(w))) byWord!.set(rankKey(w), i); });
    ranks.set(key, byWord);
  }
  let best: number | undefined;
  for (const spelling of [entry.word, ...(entry.forms ?? [])]) {
    const rank = byWord.get(rankKey(spelling));
    if (rank !== undefined && (best === undefined || rank < best)) best = rank;
  }
  return best;
}

export const BAND_SIZE = 1000;
/** Under this share known (after the made-up word correction), the test stops */
export const STOP_BELOW = 0.5;
/** A band known this well is marked known whole; past it only the words picked are */
export const WHOLE_BAND_FROM = 0.9;
/** Made-up words picked past this share make the result unreliable */
export const UNRELIABLE_FAKES = 0.2;

export interface PageWord {
  word: string;
  /** Its place on the list, from 0; none for a made-up word */
  rank?: number;
}

export interface Page {
  band: number;
  words: PageWord[];
}

export interface PageAnswer {
  band: number;
  /** Real words shown and which were picked */
  shown: number[];
  picked: number[];
  fakesShown: number;
  fakesPicked: number;
  /** The page as shown, in order, made-up words included, to look back over the answers */
  items?: { word: string; fake: boolean; picked: boolean }[];
}

// A word to ask about: not an elided start like j', nor a single letter
const askable = (word: string) => word.length > 1 && !/['’]$/.test(word);

/** How many bands the list has */
export const bandCount = (list: VocabList) => Math.ceil(list.words.length / BAND_SIZE);

// About 15% made up: 2 to 4 on a page of 20
const fakeCountFor = (size: number, random: () => number) => Math.max(1, Math.round(size * 0.15) + Math.floor(random() * 3) - 1);
// A band's askable words, in a random order
const bandRanks = (list: VocabList, band: number, random: () => number) => {
  const start = band * BAND_SIZE;
  return shuffle(list.words.slice(start, start + BAND_SIZE).map((_, i) => start + i).filter((r) => askable(list.words[r])), random);
};
const pageOf = (list: VocabList, band: number, ranks: number[], fakes: string[], random: () => number): Page => ({
  band,
  words: shuffle([...ranks.map((rank) => ({ word: list.words[rank], rank })), ...fakes.map((word) => ({ word }))], random),
});

/**
 * A page of `size` words from a band: about 15% made up (2 to 4 on a page of 20), the rest drawn at
 * random from the band, all mixed together
 */
export function makePage(list: VocabList, band: number, size: number, usedFakes: Set<string>, random: () => number = Math.random): Page {
  const fakeCount = fakeCountFor(size, random);
  const ranks = bandRanks(list, band, random).slice(0, size - fakeCount);
  const fakes = shuffle(list.fakes.filter((f) => !usedFakes.has(f)), random).slice(0, fakeCount);
  for (const f of fakes) usedFakes.add(f);
  return pageOf(list, band, ranks, fakes, random);
}

/** What a dictionary says of words: whether each has any page, and whether it's a word of the language (not a name) */
export type WordChecker = (words: string[]) => Promise<Map<string, { page: boolean; word: boolean }> | null>;

/**
 * makePage, with every word looked up first: a real word needs a dictionary entry as a word of the
 * language (names and other languages' words are swapped for the next in the band), and a made-up word
 * must have no page at all. If the lookup fails (offline), the rest of the page goes unchecked.
 */
export async function makeCheckedPage(
  list: VocabList, band: number, size: number, usedFakes: Set<string>, check: WordChecker, random: () => number = Math.random
): Promise<Page> {
  const fakeCount = fakeCountFor(size, random);
  const realCount = size - fakeCount;
  const rankPool = bandRanks(list, band, random);
  const fakePool = shuffle(list.fakes.filter((f) => !usedFakes.has(f)), random);
  const ranks: number[] = [];
  const fakes: string[] = [];
  let r = 0;
  let f = 0;
  let checking = true;
  // Spare words each round, as about 1 in 10 fail: enough that a second round is rare, since each is a wait
  for (let round = 0; round < 6 && (ranks.length < realCount || fakes.length < fakeCount); round++) {
    const rankTry = rankPool.slice(r, r + (realCount - ranks.length ? realCount - ranks.length + 6 : 0));
    const fakeTry = fakePool.slice(f, f + (fakeCount - fakes.length ? fakeCount - fakes.length + 2 : 0));
    r += rankTry.length;
    f += fakeTry.length;
    if (!rankTry.length && !fakeTry.length) break;
    const found = await check([...rankTry.map((rank) => list.words[rank]), ...fakeTry]);
    if (!found) {
      checking = false;
      break;
    }
    for (const rank of rankTry) if (ranks.length < realCount && found.get(list.words[rank])?.word) ranks.push(rank);
    for (const fake of fakeTry) if (fakes.length < fakeCount && found.get(fake) && !found.get(fake)!.page) fakes.push(fake);
  }
  // Offline, or the band ran out of checked words: fill up unchecked
  if (!checking || ranks.length < realCount) for (; r < rankPool.length && ranks.length < realCount; r++) ranks.push(rankPool[r]);
  if (!checking || fakes.length < fakeCount) for (; f < fakePool.length && fakes.length < fakeCount; f++) fakes.push(fakePool[f]);
  for (const fake of fakes) usedFakes.add(fake);
  return pageOf(list, band, ranks, fakes, random);
}

/** The share of made-up words picked so far, over the whole test */
export function falseAlarmRate(answers: PageAnswer[]): number {
  const shown = answers.reduce((n, a) => n + a.fakesShown, 0);
  const picked = answers.reduce((n, a) => n + a.fakesPicked, 0);
  return shown ? picked / shown : 0;
}

/** A page's share of its real words known, less what picking made-up words adds by guessing */
export function knownShare(answer: PageAnswer, falseAlarms: number): number {
  if (!answer.shown.length) return 0;
  const hits = answer.picked.length / answer.shown.length;
  if (falseAlarms >= 1) return 0;
  return Math.min(1, Math.max(0, (hits - falseAlarms) / (1 - falseAlarms)));
}

/** Whether the test should end after these answers: the last page under STOP_BELOW, or no bands left */
export function isTestDone(answers: PageAnswer[], list: VocabList): boolean {
  const last = answers[answers.length - 1];
  if (!last) return false;
  return knownShare(last, falseAlarmRate(answers)) < STOP_BELOW || last.band >= bandCount(list) - 1;
}

/** The pages the lists had when they stopped at 15,000 words (LYR-605 and before) */
export const FIRST_LIST_BANDS = 15;
// Where the lists have ended before: a test that got there can go on, however its last page went
const OLD_ENDS = [FIRST_LIST_BANDS, 20];

/**
 * The band an earlier test can go on from, keeping its answers: the one after its last page, when the list has
 * one and that page was at least half known, or was the last of a shorter list there was before. None when the test
 * stopped because the words got too hard.
 */
export function continueBand(answers: PageAnswer[], list: VocabList): number | null {
  const last = answers[answers.length - 1];
  if (!last || last.band >= bandCount(list) - 1) return null;
  const goesOn = OLD_ENDS.includes(last.band + 1) || knownShare(last, falseAlarmRate(answers)) >= STOP_BELOW;
  return goesOn ? last.band + 1 : null;
}

export interface TestResult {
  /** Words known, estimated from each band's share */
  estimate: number;
  /** About how far off it may be (one standard error) */
  margin: number;
  /** Each band tested and its share known */
  bands: { band: number; share: number }[];
  falseAlarms: number;
  unreliable: boolean;
  /** Bands known well enough to mark known whole */
  wholeBands: number[];
  /** Words picked in the other bands */
  pickedWords: string[];
  /**
   * The other bands' words to mark: each band's picked words, then its most common words not shown on the
   * page, until the band has its share known marked; words shown and left unpicked never are
   */
  partWords: string[];
}

export function testResult(answers: PageAnswer[], list: VocabList): TestResult {
  const falseAlarms = falseAlarmRate(answers);
  const bands = answers.map((a) => ({ band: a.band, share: knownShare(a, falseAlarms) }));
  let estimate = 0;
  let variance = 0;
  for (const a of answers) {
    const share = knownShare(a, falseAlarms);
    estimate += share * BAND_SIZE;
    if (a.shown.length) variance += (BAND_SIZE * BAND_SIZE * share * (1 - share)) / a.shown.length;
  }
  const wholeBands = bands.filter((b) => b.share >= WHOLE_BAND_FROM).map((b) => b.band);
  const whole = new Set(wholeBands);
  const partAnswers = answers.filter((a) => !whole.has(a.band));
  const pickedWords = partAnswers.flatMap((a) => a.picked.map((rank) => list.words[rank]));
  const partWords = partAnswers.flatMap((a) => {
    const start = a.band * BAND_SIZE;
    const end = Math.min(start + BAND_SIZE, list.words.length);
    const target = Math.round(knownShare(a, falseAlarms) * (end - start));
    const shown = new Set(a.shown);
    const ranks = [...a.picked];
    for (let rank = start; rank < end && ranks.length < target; rank++) if (!shown.has(rank)) ranks.push(rank);
    return ranks.map((rank) => list.words[rank]);
  });
  return {
    estimate: Math.round(estimate / 50) * 50,
    margin: Math.max(50, Math.round(Math.sqrt(variance) / 50) * 50),
    bands,
    falseAlarms,
    unreliable: falseAlarms > UNRELIABLE_FAKES,
    wholeBands,
    pickedWords,
    partWords,
  };
}

/** Every word the result marks known: whole bands' words, then each other band's share of its words */
export function wordsToMark(result: TestResult, list: VocabList): string[] {
  const words = result.wholeBands.flatMap((band) => list.words.slice(band * BAND_SIZE, (band + 1) * BAND_SIZE));
  return [...new Set([...words, ...result.partWords])];
}

/**
 * A test's answers rebuilt from the words it marked known, for a test taken before answers were kept: a
 * band with most of its words marked was known whole, and in the others the words marked are the ones
 * picked on the page (about 17 real words shown). Approximate: words already saved or listed then are
 * left out of what was marked, so shares come out a little low.
 */
export function answersFromMarked(marked: string[], list: VocabList, shown = 17): PageAnswer[] {
  const rankOf = new Map(list.words.map((w, i) => [w, i]));
  const counts = new Map<number, number>();
  for (const word of new Set(marked)) {
    const rank = rankOf.get(word);
    // A test this old had the 15,000-word list, so words further down say nothing about it
    if (rank !== undefined && rank < FIRST_LIST_BANDS * BAND_SIZE) counts.set(Math.floor(rank / BAND_SIZE), (counts.get(Math.floor(rank / BAND_SIZE)) ?? 0) + 1);
  }
  if (!counts.size) return [];
  const last = Math.max(...counts.keys());
  const answers: PageAnswer[] = [];
  for (let band = 0; band <= last; band++) {
    const count = counts.get(band) ?? 0;
    const start = band * BAND_SIZE;
    const ranks = Array.from({ length: shown }, (_, i) => start + i);
    // Most of a band marked: it was known whole
    const picked = count >= 100 ? shown : Math.min(count, shown);
    answers.push({ band, shown: ranks, picked: ranks.slice(0, picked), fakesShown: 3, fakesPicked: 0 });
  }
  return answers;
}
