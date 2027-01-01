import { levelDetails, setupOptionsLabel, startCountLabel } from '../src/utils/reviewSetup';
import { quizzesLabel, quizzesTo, type CefrProgress } from '../src/utils/cefr';

declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');
const session: string = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');

const level = (mastered: number, goal: number, goalLabel: string | null, fraction = 0.999, next: string | null = 'C2') =>
  ({ language: 'French', mastered, fraction, next, skills: ['meaning'], parts: { whole: mastered, partial: 0 }, step: { label: 'C1.7', goal, goalLabel }, quizzesLeft: goalLabel ? quizzesTo(mastered, goal, 1) : null }) as unknown as CefrProgress;

describe('Review setup (LYR-652)', () => {
  it('counts quizzes on the Reach card, as the rows do', () => {
    expect(quizzesLabel(1)).toBe('1 quiz');
    expect(quizzesLabel(2478)).toBe('2,478 quizzes');
    const card: string = readFileSync(join(__dirname, '../src/components/ReachLevel.tsx'), 'utf8');
    expect(card).toContain('${quizzesLabel(next.answers)}');
  });

  it('says the folded options on one line', () => {
    expect(setupOptionsLabel(['meaning'], 'seen', 'oldest')).toBe('Meaning · Most seen · Oldest first');
    expect(setupOptionsLabel(['writing', 'meaning'], 'missed', 'newest')).toBe('Meaning, Writing · Most missed · Newest first');
    expect(setupOptionsLabel(['meaning', 'listening', 'writing', 'speaking'], 'common', 'newest')).toBe('All skills · Most common · Newest first');
    expect(setupOptionsLabel([], 'seen', 'oldest')).toBe('No skill picked · Most seen · Oldest first');
  });

  it("names the next step once in a language's details", () => {
    expect(levelDetails(level(13780, 14400, 'C1.8'))).toEqual({ step: 'C1.8', words: '13,780/14,400 words known', left: '620 words ≈ 2,478 quizzes', percent: '99%', level: 'C2' });
    expect(levelDetails(level(9, 10, 'A0.1'))).toMatchObject({ step: 'A0.1', words: '9/10 words known', left: '1 word ≈ 2 quizzes' });
    expect(levelDetails(level(30000, 30000, null, 1, null))).toEqual({ step: null, words: '30,000 words known · Top level', left: null, percent: '100%', level: null });
  });

  it('counts words and letters on Start review', () => {
    expect(startCountLabel(10, 0)).toBe('10 words');
    expect(startCountLabel(1, 0)).toBe('1 word');
    expect(startCountLabel(0, 33)).toBe('33 letters');
    expect(startCountLabel(10, 1)).toBe('10 words + 1 letter');
  });

  it('docks only the count and Start review, once a language is ticked or a goal is left', () => {
    const docked = session.slice(session.indexOf('{/* Nothing is docked until'), session.indexOf('{!props.inline && <View style={{ height:'));
    expect(docked).toContain('<Collapse open={somethingTicked || !!goalWords}>');
    expect(docked).not.toMatch(/skillOptions|orderOptions|nextLevel/);
    expect(session).toContain('<Collapse open={picked.length > 0 || lettersOn}>');
  });
});
