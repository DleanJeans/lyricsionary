import { describe, expect, it } from 'vitest';
import { mergeUsage } from '../src/services/sync/records';
import { addLanguageUsage, languageTotals, studyKindOf } from '../src/utils/usageTime';
import { localDay } from '../src/utils/wordQuiz';

describe('books and lyrics time (LYR-221)', () => {
  it('counts the reader as books and Learn as lyrics only while lyrics show', () => {
    expect(studyKindOf('Read', false, null)).toBe('books');
    expect(studyKindOf('Learn', true, null)).toBe('lyrics');
    expect(studyKindOf('Learn', false, 'lyrics')).toBeNull();
    expect(studyKindOf('Words', true, 'books')).toBeNull();
  });

  it('keeps what Word Details was opened from', () => {
    expect(studyKindOf('WordLookup', false, 'books')).toBe('books');
    expect(studyKindOf('WordLookup', false, null)).toBeNull();
  });

  it('totals each kind by language, and sync keeps the larger time', () => {
    const now = new Date(2026, 11, 25, 12).getTime();
    const here = { books: addLanguageUsage({}, 'French', 60000, now) };
    const there = { books: addLanguageUsage({}, 'French', 90000, now), lyrics: addLanguageUsage({}, 'German', 5000, now) };
    const merged = mergeUsage(here, there);
    expect(merged.books?.[localDay(now)]?.French).toBe(90000);
    expect(languageTotals(merged.lyrics ?? {}, now)).toEqual([{ language: 'German', today: 5000, week: 5000 }]);
  });
});
