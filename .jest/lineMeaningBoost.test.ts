import type { WordEntry } from '../src/types';
import { lineBoostGains, lineBoostIds, reviewBoostLine } from '../src/utils/reviewQuiz';
import { describeWordEvent } from '../src/utils/wordHistory';
import { afterLineBoost, afterTypeAnswer, carryFromLevel, LINE_MEANING_BOOST, setSpeakingOff, skillPoints, type SkillCarry, type SkillWord } from '../src/utils/skills';

const start = new Date(2026, 11, 8, 10).getTime();
const LINE = "J'inspire l'air iodé, pulse ma liberté";

const word = (w: string, carry: SkillCarry = {}, language = 'French'): WordEntry =>
  ({
    id: w,
    word: w,
    language,
    pronunciation: 'x',
    contexts: [{ context: LINE, songId: 's1', definition: 'x' }],
    lastLookedUp: 0,
    audio: [{}],
    skillCarry: carry,
  }) as unknown as WordEntry;

const boost = (w: SkillWord) => ({ ...w, ...afterLineBoost(w, start) });

beforeEach(() => setSpeakingOff([]));

describe('line Meaning boost', () => {
  it('adds a small part of a quiz type to Meaning', () => {
    const w = boost(word('air'));
    expect(skillPoints(w, 'meaning')).toBe(LINE_MEANING_BOOST);
    expect(skillPoints(boost(w), 'meaning')).toBe(LINE_MEANING_BOOST * 2);
  });

  it('crosses from the easy half into the hard half past 50', () => {
    let w: SkillWord = word('air');
    for (let i = 0; i < 6; i++) w = boost(w);
    expect(skillPoints(w, 'meaning')).toBe(6 * LINE_MEANING_BOOST);
    // Easy quizzes ticked off already fill the easy half: the boost goes into the hard half
    let ticked: SkillWord = word('liberté');
    for (const id of ['meaning', 'lyric']) ticked = { ...ticked, ...afterTypeAnswer(ticked, id, true, false, start) };
    expect(skillPoints(ticked, 'meaning')).toBe(50);
    expect(skillPoints(boost(ticked), 'meaning')).toBe(50 + LINE_MEANING_BOOST);
  });

  it('leaves a word whose Meaning is full alone', () => {
    const known = word('ma', carryFromLevel('Known'));
    expect(afterLineBoost(known, start).skillCarry).toBe(known.skillCarry);
  });

  it('never goes past 100 and sets a refresh once the word is full', () => {
    let w: SkillWord = word('pulse', { ...carryFromLevel('Known'), meaning: { easy: 2, hard: 1.7 } });
    expect(skillPoints(w, 'meaning')).toBeLessThan(100);
    w = boost(w);
    expect(skillPoints(w, 'meaning')).toBe(100);
    expect(w.refresh?.next).toBeGreaterThan(start);
  });

  it('finds the other saved words in the line, each once, without the asked word or other languages', () => {
    const words = [word('inspire'), word('air'), word('iodé'), word('liberté'), word('pulse', {}, 'English')];
    expect(lineBoostIds(LINE, 'French', words, 'iodé').sort()).toEqual(['air', 'inspire']);
  });

  it('stops at the commas around the asked word (LYR-291)', () => {
    const words = [word('inspire'), word('air'), word('iodé'), word('pulse'), word('liberté')];
    expect(lineBoostIds(LINE, 'French', words, 'liberté')).toEqual(['pulse']);
    expect(lineBoostIds('air 1,5 iodé; liberté', 'French', words, 'iodé')).toEqual(['air']);
    expect(lineBoostIds(LINE, 'French', words, 'absent')).toEqual([]);
  });

  it('reaches 2 words before and after the asked word (LYR-291)', () => {
    const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((w) => word(w, {}, 'English'));
    expect(lineBoostIds('one two three four five six seven', 'English', words, 'four').sort()).toEqual(['five', 'six', 'three', 'two']);
  });

  it('is 10 points, as DJ asked (LYR-9)', () => {
    expect(LINE_MEANING_BOOST).toBe(10);
  });

  it('lists the words that get points with their Meaning before and after, leaving out full ones', () => {
    const words = [word('inspire'), word('air', { meaning: { easy: 2 } }), word('iodé'), word('liberté', carryFromLevel('Known'))];
    const gains = lineBoostGains(LINE, 'French', words, 'iodé', start);
    expect(gains.map((g) => [g.entry.id, g.from, g.to]).sort()).toEqual([
      ['air', 50, 60],
      ['inspire', 0, 10],
    ]);
  });

  it('describes a boost in the word history', () => {
    expect(describeWordEvent({ at: start, boost: { skill: 'meaning', from: 50, to: 60, by: 'iodé' } })).toBe('Meaning +10 (50→60), from filling in iodé');
    expect(describeWordEvent({ at: start, boost: { skill: 'meaning', from: 0, to: 10 } })).toBe('Meaning +10 (0→10)');
  });

  it('is not shared in Review when saying the word follows the answer (LYR-373)', () => {
    expect(reviewBoostLine('lyric', LINE, true)).toBeUndefined();
    expect(reviewBoostLine('lyric', LINE, false)).toBe(LINE);
    expect(reviewBoostLine('meaning', LINE, false)).toBeUndefined();
  });
});
