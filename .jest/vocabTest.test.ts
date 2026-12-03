import { BAND_SIZE, falseAlarmRate, isTestDone, knownShare, makePage, testResult, vocabList, wordsToMark, type PageAnswer } from '../src/utils/vocabTest';

const list = vocabList('French')!;
// A steady random, so pages come out the same each run
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('vocabulary test', () => {
  it('has the French list, without names', () => {
    expect(list.words.length).toBe(15000);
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
});
