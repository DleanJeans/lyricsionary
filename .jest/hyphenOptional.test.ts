import { checkDictation } from '../src/utils/dictation';
import { missedHyphen } from '../src/utils/hyphens';
import { slipDiff } from '../src/utils/letterDiff';
import { checkTypedAnswer } from '../src/utils/wordQuiz';

// LYR-659: a typed answer doesn't need the word's hyphen
describe('hyphen left out (LYR-659)', () => {
  it.each(['dis moi', 'dismoi', 'Dis Moi!', 'dis-moi'])('counts "%s" as dis-moi', (typed) => {
    expect(checkTypedAnswer(typed, 'dis-moi')).toBe('right');
  });

  it('counts every hyphen left out, some or all, and the non-breaking one', () => {
    expect(checkTypedAnswer('rendez vous', 'rendez-vous')).toBe('right');
    expect(checkTypedAnswer('je ne sais-quoi', 'je-ne-sais-quoi')).toBe('right');
    expect(checkTypedAnswer('dis moi', 'dis\u2011moi')).toBe('right');
    expect(checkTypedAnswer('dis-moi', 'dis\u2011moi')).toBe('right');
  });

  it('still says the accents or the capital are off', () => {
    expect(checkTypedAnswer('repete moi', 'répète-moi')).toBe('accents');
    expect(checkTypedAnswer('e mail', 'E-Mail', true)).toBe('capital');
  });

  it('is still wrong for another word, or a hyphen the word has none of', () => {
    expect(checkTypedAnswer('dis toi', 'dis-moi')).toBe('wrong');
    expect(checkTypedAnswer('moi dis', 'dis-moi')).toBe('wrong');
    expect(checkTypedAnswer('di smoi', 'dis-moi')).toBe('wrong');
    expect(checkTypedAnswer('dis-moi', 'dis moi')).toBe('wrong');
    expect(checkTypedAnswer('dis - moi', 'dis-moi')).toBe('wrong');
  });

  it('marks the left-out hyphen in the spelling shown', () => {
    for (const typed of ['dis moi', 'dismoi']) {
      expect(missedHyphen(typed, 'dis-moi')).toBe(true);
      expect(slipDiff(typed, 'dis-moi')?.filter((o) => o.t !== 'eq')).toMatchObject([{ b: '-' }]);
    }
    expect(missedHyphen('dis-moi', 'dis-moi')).toBe(false);
    expect(missedHyphen('chen', '-chen')).toBe(false);
  });

  it.each(['dis moi encore', 'dismoi encore'])('counts the word in a typed line: "%s"', (typed) => {
    const result = checkDictation('Dis-moi encore', typed);
    expect(result.words.map((w) => w.mark)).toEqual(['right', 'right']);
    expect(result.words.map((w) => !!w.noHyphen)).toEqual([true, false]);
    expect(result.extra).toEqual([]);
  });

  it('lines up a hyphenated word beside the same words apart', () => {
    const result = checkDictation('dis moi, dis-moi', 'dis moi dis moi');
    expect(result.words.map((w) => w.mark)).toEqual(['right', 'right', 'right']);
    expect(result.extra).toEqual([]);
  });

  it('leaves the hyphen unmarked when typed', () => {
    expect(checkDictation('Dis-moi', 'dis-moi').words[0].noHyphen).toBeUndefined();
    expect(checkDictation('Dis-moi', 'dis toi').words[0].mark).toBe('missed');
  });
});
