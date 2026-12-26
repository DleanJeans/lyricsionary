import { wordScore, skillPoints, type SkillWord } from '../src/utils/skills';

// A word with a meaning only: Type the word is its one Writing quiz
const word = (quizTypes: SkillWord['quizTypes']): SkillWord => ({
  language: 'french',
  pronunciation: '',
  audio: [],
  contexts: [{ context: '', definition: 'bottle' }],
  skillCarry: { meaning: { easy: 2, hard: 2 } },
  quizTypes,
});

describe('a skill only an extra type gives (LYR-297)', () => {
  it('never lowers the score when it is first earned', () => {
    const before = word(undefined);
    const after = word({ 'meaning-typed': { correct: true, at: 1 } });
    expect(skillPoints(after, 'writing')).toBeGreaterThan(0);
    expect(wordScore(after)).toBeGreaterThanOrEqual(wordScore(before));
  });
});
