import { readFileSync } from 'fs';

// LYR-481: the bar moved on at about 90% and jumped back to empty
describe('Word of the day progress bar', () => {
  const source = readFileSync('src/components/WordOfTheDay.tsx', 'utf8');

  it('runs back to empty, fills, and sits full before the next language', () => {
    const run = source.slice(source.indexOf('withSequence(\n'), source.indexOf('return () => cancelAnimation'));
    const drain = run.indexOf('withTiming(0, { duration: DRAIN_MS');
    const fill = run.indexOf('withTiming(1, { duration: WORD_OF_THE_DAY_SECONDS * 1000');
    const hold = run.indexOf('FULL_MS');
    const next = run.indexOf('scheduleOnRN(next)');
    expect(drain).toBeGreaterThan(-1);
    expect(fill).toBeGreaterThan(drain);
    expect(hold).toBeGreaterThan(fill);
    expect(next).toBeGreaterThan(hold);
    expect(source).not.toContain('progress.value = 0');
  });

  it('keeps timing with reduced motion on, and its ends clear of the card corners', () => {
    expect(source).toContain('ReduceMotion.Never');
    expect(source).toMatch(/track: \{[^}]*left: Radius\.card, right: Radius\.card/);
  });
});
