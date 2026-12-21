import { readFileSync } from 'fs';
import { join } from 'path';
import { hintCost, hintCostLabel, hintSegmentLabel, PICK_SEGMENT_LABEL } from '../src/utils/hintSection';

describe('quiz hint section (LYR-136)', () => {
  it('shows +25 struck through and +0 when a hint would cost the answer', () => {
    expect(hintCost({ costs: true, refreshing: false })).toEqual({ kind: 'lose', points: 25 });
    expect(hintCostLabel(hintCost({ costs: true, refreshing: false }))).toBe('Hints. This answer earns 0 points instead of 25');
  });

  it('shows −25 points on a refresh and nothing once the hint is free', () => {
    expect(hintCost({ costs: true, refreshing: true })).toEqual({ kind: 'refresh', points: 25 });
    expect(hintCost({ costs: false, refreshing: true })).toBeNull();
    expect(hintCostLabel(null)).toBe('Hints');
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
