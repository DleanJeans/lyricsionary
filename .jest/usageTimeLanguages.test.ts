import { describe, expect, it } from 'vitest';
import { languageTotals, usageRows } from '../src/utils/usageTime';
import { localDay } from '../src/utils/wordQuiz';

describe('languageTotals (LYR-170)', () => {
  it('leaves out time with no language', () => {
    const now = new Date(2026, 11, 19, 12).getTime();
    const log = { [localDay(now)]: { French: 60000, unknown: 300000 } };
    expect(languageTotals(log, now)).toEqual([{ language: 'French', today: 60000, week: 60000 }]);
  });
});

describe('usageRows (LYR-610)', () => {
  const none = (language: string) => ({ language, today: 0, week: 0 });
  const spent = (language: string, week: number) => ({ language, today: 0, week });
  const six = ['French', 'German', 'Italian', 'Spanish', 'Dutch', 'Korean'].map((l, i) => spent(l, 60 - i));

  it('lists the languages being learned with no time yet', () => {
    expect(usageRows([spent('French', 5)], ['French', 'Russian'], none)).toEqual([spent('French', 5), none('Russian')]);
  });

  it('keeps to five languages, but for the ones being learned', () => {
    expect(usageRows(six, [], none)).toHaveLength(5);
    expect(usageRows(six, ['Korean'], none).map((l) => l.language)).toEqual(six.map((l) => l.language));
  });
});
