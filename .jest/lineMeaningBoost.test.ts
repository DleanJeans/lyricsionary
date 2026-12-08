import type { WordEntry } from '../src/types';
import { lineBoostIds } from '../src/utils/reviewQuiz';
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
    for (let i = 0; i < 4; i++) w = boost(w);
    expect(skillPoints(w, 'meaning')).toBe(60);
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
    let w: SkillWord = word('pulse', { ...carryFromLevel('Known'), meaning: { easy: 2, hard: 1.5 } });
    expect(skillPoints(w, 'meaning')).toBeLessThan(100);
    w = boost(w);
    expect(skillPoints(w, 'meaning')).toBe(100);
    expect(w.refresh?.next).toBeGreaterThan(start);
  });

  it('finds the other saved words in the line, each once, without the asked word or other languages', () => {
    const words = [word('inspire'), word('air'), word('iodé'), word('liberté'), word('pulse', {}, 'English')];
    expect(lineBoostIds(LINE, 'French', words, 'iodé').sort()).toEqual(['air', 'inspire', 'liberté']);
  });
});
