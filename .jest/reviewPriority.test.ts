import type { WordEntry } from '../src/types';
import { DEFAULT_REVIEW_PRIORITY, isReviewPriority, normalizeReviewPriority, prioritizeItems, type ReviewPriority } from '../src/utils/reviewQuiz';
import { frequencyRank } from '../src/utils/vocabTest';

const word = (id: string, text: string, language = 'French', extra: Partial<WordEntry> = {}): WordEntry => ({
  id, word: text, language, pronunciation: '', contexts: [{ context: `x ${text}`, definition: 'meaning' }], lastLookedUp: 0, ...extra,
});
const off: ReviewPriority = { missed: false, seen: false, common: false, saved: 'newest' };

describe('Review Prioritize: Most seen and Most common', () => {
  it('ranks French words by the vocabulary test frequency list, forms included', () => {
    expect(frequencyRank(word('1', 'est'))).toBe(2);
    expect(frequencyRank(word('2', 'Je'))).toBe(1);
    expect(frequencyRank(word('3', 'zzzzz'))).toBeUndefined();
    // A merged form higher on the list counts
    expect(frequencyRank(word('4', 'zzzzz', 'French', { forms: ['pas'] }))).toBe(3);
    // No list for German
    expect(frequencyRank(word('5', 'ist', 'German'))).toBeUndefined();
  });

  it('puts the most common words first, words off the list and other languages after', () => {
    const items = [word('a', 'zzzzz', 'French', { savedAt: 3 }), word('b', 'ist', 'German', { savedAt: 2 }), word('c', 'pas'), word('d', 'de')];
    const ids = prioritizeItems(items.map((entry) => ({ entry })), { ...off, common: true }).map((i) => i.entry.id);
    expect(ids).toEqual(['d', 'c', 'a', 'b']);
    // Off: the saved date alone
    expect(prioritizeItems(items.map((entry) => ({ entry })), off).map((i) => i.entry.id).slice(0, 2)).toEqual(['a', 'b']);
  });

  it('keeps an old choice: its Most common becomes Most seen and the new Most common starts off', () => {
    const legacy = { missed: true, common: true, saved: 'oldest' };
    expect(isReviewPriority(legacy)).toBe(true);
    expect(normalizeReviewPriority(legacy as any)).toEqual({ missed: true, seen: true, common: false, saved: 'oldest' });
    expect(normalizeReviewPriority({ missed: false, common: false, saved: 'newest' } as any).seen).toBe(false);
    const now = { missed: true, seen: false, common: true, saved: 'newest' };
    expect(isReviewPriority(now)).toBe(true);
    expect(normalizeReviewPriority(now as ReviewPriority)).toEqual(now);
    expect(isReviewPriority({ missed: true, seen: 'x', common: true, saved: 'newest' })).toBe(false);
    expect(DEFAULT_REVIEW_PRIORITY).toEqual({ missed: true, seen: true, common: false, saved: 'newest' });
  });
});
