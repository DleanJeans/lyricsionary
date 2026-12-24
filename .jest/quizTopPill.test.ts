import { commonRange, commonRangeLabel } from '../src/utils/topModes';
import { missedCountLabel } from '../src/utils/wordHistory';
import { readFileSync } from 'fs';

describe('Top #n pill during the review quiz (LYR-189)', () => {
  it('puts a Common place in a range that roughly doubles, so the place is not given away', () => {
    expect(commonRange(1)).toEqual({ from: 1, to: 50 });
    expect(commonRange(50)).toEqual({ from: 1, to: 50 });
    expect(commonRange(51)).toEqual({ from: 50, to: 100 });
    expect(commonRange(100)).toEqual({ from: 50, to: 100 });
    expect(commonRange(150)).toEqual({ from: 100, to: 200 });
    expect(commonRange(500)).toEqual({ from: 200, to: 500 });
    expect(commonRange(1001)).toEqual({ from: 1000, to: 2000 });
    expect(commonRange(10001)).toEqual({ from: 10000, to: 15000 });
    expect(commonRange(15000)).toEqual({ from: 10000, to: 15000 });
    expect(commonRange(15001)).toEqual({ from: 15000, to: 20000 });
  });

  it('writes the range as the pill shows it', () => {
    expect(commonRangeLabel(75)).toBe('Top #50-100 common');
    expect(commonRangeLabel(61)).toBe('Top #50-100 common');
    expect(commonRangeLabel(1500)).toBe('Top #1,000-2,000 common');
    expect(commonRangeLabel(12000)).toBe('Top #10,000-15,000 common');
  });

  it('says how often a word was missed, none if never', () => {
    expect(missedCountLabel({ quiz: { wrong: 3 } as any })).toBe('Missed 3 times');
    expect(missedCountLabel({ quiz: { wrong: 1 } as any })).toBe('Missed once');
    expect(missedCountLabel({ quiz: { wrong: 0 } as any })).toBeNull();
    expect(missedCountLabel({})).toBeNull();
  });

  it('keeps the quiz pill out of reach of Words, which would show the answer', () => {
    const src = readFileSync('src/components/WordStanding.tsx', 'utf8');
    const pill = src.slice(src.indexOf('export function QuizStandingPill'), src.indexOf('export function WrongPill'));
    expect(pill).not.toMatch(/openWordsTop/);
    const review = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(review).toMatch(/\{!answered && <QuizStandingPill /);
  });
});
