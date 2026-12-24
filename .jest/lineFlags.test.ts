// @ts-nocheck
import { isMultilingualSong, lineFlagRuns, runFlagBox } from '../src/utils/lineFlags';

describe('line flags (LYR-70)', () => {
  it('brackets a run of another language with flags', () => {
    // "Per te, je refuserai" with per and te Italian
    const runs = lineFlagRuns(['Italian', undefined, 'Italian', undefined, 'French', 'French'], 'French');
    expect([...runs.starts]).toEqual([[0, 'Italian']]);
    expect([...runs.ends]).toEqual([[2, 'Italian']]);
  });
  it('gives each separate run its own flags, and a single word both', () => {
    const runs = lineFlagRuns(['French', 'Italian', 'French', 'Italian'], 'French');
    expect([...runs.starts]).toEqual([[1, 'Italian'], [3, 'Italian']]);
    expect([...runs.ends]).toEqual([[1, 'Italian'], [3, 'Italian']]);
  });
  it('has no runs on a line in one language', () => {
    const runs = lineFlagRuns(['French', undefined, 'French'], 'French');
    expect(runs.starts.size + runs.ends.size).toBe(0);
  });
  it('only flags songs in several languages', () => {
    expect(isMultilingualSong({ originalLanguages: ['French', 'Italian'] })).toBe(true);
    expect(isMultilingualSong({ originalLanguages: ['French'] })).toBe(false);
    expect(isMultilingualSong(undefined)).toBe(false);
  });
});

describe('runFlagBox', () => {
  it('lifts the flag to the top of the word line, not above the meaning/IPA', () => {
    const b = runFlagBox(20);
    expect(b.fontSize).toBe(10);
    expect(b.marginBottom + b.lineHeight).toBeCloseTo(20 * 1.6);
  });
});
