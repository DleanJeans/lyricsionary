import { describe, expect, it } from 'vitest';
import { languageTotals } from '../src/utils/usageTime';
import { localDay } from '../src/utils/wordQuiz';

describe('languageTotals (LYR-170)', () => {
  it('leaves out time with no language', () => {
    const now = new Date(2026, 11, 19, 12).getTime();
    const log = { [localDay(now)]: { French: 60000, unknown: 300000 } };
    expect(languageTotals(log, now)).toEqual([{ language: 'French', today: 60000, week: 60000 }]);
  });
});
