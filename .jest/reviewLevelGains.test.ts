import { gainBarAt, levelsMoved, reviewLevelGains, signedWords } from '../src/utils/reviewLevels';
import { afterTypeAnswer, setSpeakingOff } from '../src/utils/skills';

const start = new Date(2026, 11, 10, 10).getTime();
const word = (id: string, language: string): any => ({ id, language, text: id, pronunciation: 'x', contexts: [{ context: 'a b' }], audio: [{}] });
const answer = (w: any, ...types: string[]) => types.reduce((acc, id) => ({ ...acc, ...afterTypeAnswer(acc, id, true, false, start) }), w);

beforeEach(() => setSpeakingOff([]));

describe('Review done level progress (LYR-65)', () => {
  it('gives each language a row per quizzed skill, then the average, with the points the review gave', () => {
    const before = [word('a', 'French'), word('b', 'French'), word('c', 'German')];
    const after = [answer(before[0], 'meaning', 'lyric'), answer(before[1], 'meaning-listen'), before[2]];
    const gains = reviewLevelGains(before, after, [
      { language: 'French', typeId: 'meaning' },
      { language: 'French', typeId: 'meaning-listen' },
      { language: 'German', typeId: 'lyric-typed' },
    ]);
    const french = gains.find((g) => g.language === 'French')!;
    expect(french.skills.map((s) => s.skill)).toEqual(['meaning', 'listening']);
    expect(french.skills.every((s) => s.points > 0)).toBe(true);
    expect(french.points).toBe(french.skills.reduce((sum, s) => sum + s.points, 0));
    expect(french.average.skill).toBe('average');
    // Quizzed but wrong: the skills still show, at +0
    const german = gains.find((g) => g.language === 'German')!;
    expect(german.skills.map((s) => s.skill)).toEqual(['meaning', 'writing']);
    expect(german.points).toBe(0);
  });

  it('counts every word a quiz moved, as a line quiz moves the saved words of its line', () => {
    const before = [word('a', 'French'), word('b', 'French')];
    const after = [before[0], answer(before[1], 'meaning')];
    const [french] = reviewLevelGains(before, after, [{ language: 'French', typeId: 'line-translate' }]);
    expect(french.skills.find((s) => s.skill === 'meaning')!.points).toBeGreaterThan(0);
  });

  it('moves the bar to the end and starts the new level when a level is reached', () => {
    expect(levelsMoved({ before: { level: 'A1' } as any, after: { level: 'A2' } as any })).toBe(1);
    expect(levelsMoved({ before: { level: 'A0' } as any, after: { level: 'A1' } as any })).toBe(1);
    expect(gainBarAt(0.9, 0.1, 1, 0)).toEqual({ base: 0.9, seg: 0, newLevel: false });
    expect(gainBarAt(0.9, 0.1, 1, 0.49).seg).toBeCloseTo(0.098, 2);
    expect(gainBarAt(0.9, 0.1, 1, 1)).toEqual({ base: 0, seg: 0.1, newLevel: true });
    // Within a level the gained part grows after the old fill
    expect(gainBarAt(0.4, 0.5, 0, 1).base).toBe(0.4);
    expect(gainBarAt(0.4, 0.5, 0, 1).seg).toBeCloseTo(0.1);
    // Lost ground shrinks away
    expect(gainBarAt(0.5, 0.4, 0, 1).seg).toBe(0);
  });

  it('shows the gains in words: 100 points in a skill, 400 across all four skills for the language', () => {
    const before = [word('a', 'French'), word('b', 'French')];
    const after = [answer(before[0], 'meaning'), answer(before[1], 'meaning')];
    const [french] = reviewLevelGains(before, after, [
      { language: 'French', typeId: 'meaning' },
      { language: 'French', typeId: 'meaning' },
    ]);
    const meaning = french.skills.find((s) => s.skill === 'meaning')!;
    expect(meaning.words).toBeCloseTo(meaning.points / 100);
    expect(french.words).toBeCloseTo(french.points / 400);
    // With Speaking off, a word is known in three skills
    setSpeakingOff(['French']);
    const [noSpeaking] = reviewLevelGains(before, after, [{ language: 'French', typeId: 'meaning' }]);
    expect(noSpeaking.words).toBeCloseTo(noSpeaking.points / 300);
  });

  it('writes words gained with up to two decimals', () => {
    expect(signedWords(2.5)).toBe('+2.5');
    expect(signedWords(0.0625)).toBe('+0.06');
    expect(signedWords(0)).toBe('+0');
    expect(signedWords(-0.25)).toBe('\u22120.25');
  });
});
