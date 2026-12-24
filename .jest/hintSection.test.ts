import { readFileSync } from 'fs';
import { join } from 'path';
import { LINE_BOOST_TYPES, quizHintedPoints, SKILL_TYPES } from '../src/utils/skills';
import { easedTypeId, hintCost, hintCostLabel, hintSegmentLabel, isWritingQuiz, paidHints, PICK_SEGMENT_LABEL, writingHintCost } from '../src/utils/hintSection';

describe('quiz hint section (LYR-136)', () => {
  it('shows −15 points when a hint would cost the answer', () => {
    expect(hintCost({ costs: true, refreshing: false })).toEqual({ kind: 'lose', points: 15 });
    expect(hintCostLabel(hintCost({ costs: true, refreshing: false }))).toBe('Hints. This answer earns 15 points less');
  });

  it('shows −25 points on a refresh and nothing once the hint is free', () => {
    expect(hintCost({ costs: true, refreshing: true })).toEqual({ kind: 'refresh', points: 25 });
    expect(hintCost({ costs: false, refreshing: true })).toBeNull();
    expect(hintCostLabel(null)).toBe('Hints');
  });

  it('a hinted right answer keeps 10 of the 25, however many hints', () => {
    expect([0, 1, 2, 3].map(quizHintedPoints)).toEqual([25, 10, 10, 10]);
  });

  it('keeps "Hint" and the cost out of the segments', () => {
    expect(hintSegmentLabel('reveal')).toBe('Show translation');
    expect(hintSegmentLabel('highlight')).toBe('Highlight meaning');
    expect(hintSegmentLabel('audio')).toBe('Hear it');
    expect(PICK_SEGMENT_LABEL).toBe('Pick from 4');
    const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(src).not.toMatch(/won't count/);
    expect(src).not.toMatch(/Hint · /);
  });

  it('sits at the bottom of the quiz, right above "I don\'t remember"', () => {
    const review = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(review).toMatch(/aboveGiveUp=\{sayHintsOpen\.length \? \(/);
    expect(review).toMatch(/\) : nextHint \|\| showPickHint \? \(/);
    const quiz = readFileSync(join(__dirname, '../src/components/WordQuiz.tsx'), 'utf8');
    const slot = quiz.indexOf('{!answered && aboveGiveUp}');
    expect(slot).toBeGreaterThan(-1);
    expect(quiz.indexOf("I don't remember", slot)).toBeGreaterThan(slot);
  });
});

describe('writing quiz hints (LYR-291)', () => {
  const blind = { writing: true, translationHidden: true, pickSwitched: false };

  it('counts typed Writing quizzes only', () => {
    expect(isWritingQuiz({ typeId: 'lyric-typed-blind', typed: true })).toBe(true);
    expect(isWritingQuiz({ typeId: 'lyric-listen-typed', typed: true })).toBe(true);
    expect(isWritingQuiz({ typeId: 'lyric-blind' })).toBe(false);
    expect(isWritingQuiz({ typeId: 'say-word', typed: true, speak: true })).toBe(false);
  });

  it('shows the translation for free, without points for the other words in the line', () => {
    expect(paidHints(1, blind)).toBe(0);
    expect(quizHintedPoints(paidHints(1, blind))).toBe(25);
    expect(paidHints(2, blind)).toBe(1);
    expect(writingHintCost('reveal', { costs: true, refreshing: false })).toBe(0);
    for (const t of SKILL_TYPES.filter((t) => t.skills.includes('writing'))) expect(LINE_BOOST_TYPES).not.toContain(t.id);
  });

  it('keeps the cost of Highlight, and of the translation in other quizzes', () => {
    expect(paidHints(1, { ...blind, translationHidden: false })).toBe(1);
    expect(paidHints(1, { ...blind, writing: false })).toBe(1);
    expect(writingHintCost('highlight', { costs: true, refreshing: false })).toBe(15);
    expect(writingHintCost('highlight', { costs: false, refreshing: false })).toBe(0);
  });

  it('costs all 25 points to switch to Pick from 4, which stays a hinted answer', () => {
    expect(writingHintCost('pick', { costs: true, refreshing: false })).toBe(25);
    expect(paidHints(1, { ...blind, pickSwitched: true })).toBe(1);
  });

  it('turns Hard into Easy once the translation is shown', () => {
    expect(easedTypeId('lyric-typed-blind', true)).toBe('lyric-typed');
    expect(easedTypeId('lyric-typed-blind', false)).toBe('lyric-typed-blind');
    expect(easedTypeId('lyric-blind', true)).toBe('lyric-blind');
  });
});
