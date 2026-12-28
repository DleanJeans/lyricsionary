import { BAND_SIZE, falseAlarmRate, isTestDone, knownShare, answersFromMarked, makeCheckedPage, makePage, continueBand, testResult, vocabList, wordsToMark, type PageAnswer } from '../src/utils/vocabTest';

const list = vocabList('French')!;
// A steady random, so pages come out the same each run
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('vocabulary test', () => {
  it('has the French list, without names', () => {
    expect(list.words.length).toBe(20000);
    expect(list.words.slice(0, 5)).toEqual(['de', 'je', 'est', 'pas', 'le']);
    expect(list.words).not.toContain('greg');
    expect(list.fakes.some((f) => list.words.includes(f))).toBe(false);
  });

  it('makes a page from one band with 2 to 4 made-up words and no elided starts', () => {
    const used = new Set<string>();
    const page = makePage(list, 3, 20, used, seeded(5));
    expect(page.words).toHaveLength(20);
    const fakes = page.words.filter((w) => w.rank === undefined);
    expect(fakes.length).toBeGreaterThanOrEqual(2);
    expect(fakes.length).toBeLessThanOrEqual(4);
    expect(used.size).toBe(fakes.length);
    for (const w of page.words) if (w.rank !== undefined) {
      expect(w.rank).toBeGreaterThanOrEqual(3 * BAND_SIZE);
      expect(w.rank).toBeLessThan(4 * BAND_SIZE);
      expect(w.word.endsWith("'")).toBe(false);
    }
  });

  it('swaps words Wiktionary has no word entry for, and made-up words it has a page for', async () => {
    const asked: string[][] = [];
    // Every third real word is a "name"; every other made-up word "exists"
    const check = async (words: string[]) => {
      asked.push(words);
      return new Map(words.map((w, i) => [w, list.fakes.includes(w) ? { page: i % 2 === 0, word: false } : { page: true, word: i % 3 !== 0 }]));
    };
    const used = new Set<string>();
    const page = await makeCheckedPage(list, 2, 20, used, check, seeded(9));
    expect(page.words).toHaveLength(20);
    const verdicts = new Map<string, boolean>();
    for (const batch of asked) for (const [i, w] of batch.entries()) verdicts.set(w, list.fakes.includes(w) ? i % 2 !== 0 : i % 3 !== 0);
    for (const w of page.words) expect(verdicts.get(w.word)).toBe(true);
    expect(used.size).toBe(page.words.filter((w) => w.rank === undefined).length);
  });

  it('fills a page unchecked when the lookup fails', async () => {
    const page = await makeCheckedPage(list, 1, 20, new Set(), async () => null, seeded(3));
    expect(page.words).toHaveLength(20);
  });

  const answer = (band: number, known: number, of = 17, fakesPicked = 0): PageAnswer => ({
    band,
    shown: Array.from({ length: of }, (_, i) => band * BAND_SIZE + i),
    picked: Array.from({ length: known }, (_, i) => band * BAND_SIZE + i),
    fakesShown: 3,
    fakesPicked,
  });

  it('lowers a page by the made-up words picked and stops under half known', () => {
    const answers = [answer(0, 17), answer(1, 17, 17, 1), answer(2, 8)];
    const rate = falseAlarmRate(answers);
    expect(rate).toBeCloseTo(1 / 9);
    expect(knownShare(answers[2], rate)).toBeCloseTo((8 / 17 - rate) / (1 - rate));
    expect(isTestDone(answers.slice(0, 2), list)).toBe(false);
    expect(isTestDone(answers, list)).toBe(true);
  });

  it('marks whole bands known 90%+, then each other band up to its share known', () => {
    const answers = [answer(0, 17), answer(1, 16), answer(2, 12), answer(3, 5)];
    const result = testResult(answers, list);
    expect(result.wholeBands).toEqual([0, 1]);
    expect(result.pickedWords).toHaveLength(17);
    expect(result.estimate).toBeGreaterThan(1400);
    const shares = result.bands.filter((b) => b.band >= 2).map((b) => Math.round(b.share * BAND_SIZE));
    expect(result.partWords).toHaveLength(shares[0] + shares[1]);
    // Words shown and left unpicked aren't marked
    expect(result.partWords).not.toContain(list.words[2 * BAND_SIZE + 12]);
    expect(result.partWords).toContain(list.words[2 * BAND_SIZE + 17]);
    const marked = wordsToMark(result, list);
    expect(marked.length).toBeGreaterThan(2 * BAND_SIZE + 17);
    expect(Math.abs(marked.length - result.estimate)).toBeLessThan(60);
    expect(result.unreliable).toBe(false);
  });

  it('goes on from the old 15,000-word list, or a test stopped while half known', () => {
    const upTo = (band: number, lastKnown: number) => [...Array.from({ length: band }, (_, b) => answer(b, 17)), answer(band, lastKnown)];
    expect(continueBand(upTo(14, 12), list)).toBe(15);
    expect(continueBand(upTo(14, 3), list)).toBe(15);
    expect(continueBand(upTo(5, 12), list)).toBe(6);
    expect(continueBand(upTo(5, 3), list)).toBeNull();
    expect(continueBand(upTo(19, 17), list)).toBeNull();
    expect(continueBand([], list)).toBeNull();
    // Words past the old list don't stretch a rebuilt result
    expect(answersFromMarked([list.words[17000]], list)).toEqual([]);
  });

  it('has book words and hyphenated ones in English, after the 20,000 from subtitles', () => {
    const english = vocabList('English')!;
    for (const word of ['well-being', 'in-depth', 'connectivity', 'facets', 'simplistic', 'flourishing', 'riveting', 'addictions']) {
      expect(english.words.indexOf(word)).toBeGreaterThanOrEqual(20000);
    }
    // A test finished on the 20,000-word list goes on
    const answers = Array.from({ length: 20 }, (_, b) => answer(b, b === 19 ? 3 : 17));
    expect(continueBand(answers, english)).toBe(20);
  });

  it('rebuilds answers from the words a test marked', () => {
    const marked = [
      ...list.words.slice(0, 950),
      ...list.words.slice(1000, 1000 + 13),
      ...list.words.slice(2000, 2000 + 9),
    ];
    const answers = answersFromMarked(marked, list);
    expect(answers.map((a) => a.band)).toEqual([0, 1, 2]);
    expect(answers.map((a) => a.picked.length)).toEqual([17, 13, 9]);
    const result = testResult(answers, list);
    expect(result.wholeBands).toEqual([0]);
    expect(Math.abs(result.estimate - (1000 + 1000 * (13 + 9) / 17))).toBeLessThan(60);
    expect(answersFromMarked([], list)).toEqual([]);
  });
});
