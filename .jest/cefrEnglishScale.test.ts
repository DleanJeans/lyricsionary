import { cefrScale } from '../src/utils/cefr';

describe('English level numbers (LYR-605)', () => {
  it('uses the same chart as French, and only English moves', () => {
    expect(cefrScale('English').words).toEqual([500, 1200, 2500, 4000, 8000, 16000]);
    expect(cefrScale('en').words).toEqual(cefrScale('French').words);
    // A language with no scale of its own keeps the older study's numbers
    expect(cefrScale('Swedish').words).toEqual([790, 1500, 2750, 3250, 3750, 4500]);
  });
});
