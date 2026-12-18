import type { WordEntry } from '../src/types';
import { DEFAULT_REVIEW_PRIORITY, isReviewPriority, normalizeReviewPriority, prioritizeItems, type ReviewPriority } from '../src/utils/reviewQuiz';
import { frequencyRank, hasVocabTest, vocabList } from '../src/utils/vocabTest';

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
    // No list for Japanese
    expect(frequencyRank(word('5', 'です', 'Japanese'))).toBeUndefined();
  });

  it('puts the most common words first, words off the list and other languages after', () => {
    const items = [word('a', 'zzzzz', 'French', { savedAt: 3 }), word('b', 'です', 'Japanese', { savedAt: 2 }), word('c', 'pas'), word('d', 'de')];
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

  it('has lists for German, Italian, Spanish, Portuguese and Russian too', () => {
    expect(frequencyRank(word('1', 'ich', 'German'))).toBe(0);
    // German nouns are capitalized on the list, and found whatever the case
    expect(vocabList('German')!.words).toContain('Haus');
    expect(frequencyRank(word('2', 'Haus', 'German'))).toBe(frequencyRank(word('3', 'haus', 'German')));
    expect(frequencyRank(word('4', 'que', 'Spanish'))).toBeLessThan(5);
    expect(frequencyRank(word('5', 'você', 'Portuguese'))).toBeLessThan(10);
    expect(frequencyRank(word('6', 'non', 'Italian'))).toBeLessThan(5);
    // ё counts as е, as subtitles write it
    expect(frequencyRank(word('7', 'всё', 'Russian'))).toBe(frequencyRank(word('8', 'все', 'Russian')));
    expect(frequencyRank(word('9', 'всё', 'Russian'))).toBeDefined();
  });

  it.each(['German', 'Italian', 'Spanish', 'Portuguese', 'Russian'])('%s list: 15,000 words, no names, made-up words not real', (language) => {
    expect(hasVocabTest(language)).toBe(true);
    const list = vocabList(language)!;
    expect(list.words).toHaveLength(15000);
    expect(new Set(list.words.map((w) => w.toLowerCase())).size).toBe(15000);
    expect(list.fakes.length).toBe(3000);
    const real = new Set(list.words.map((w) => w.toLowerCase()));
    expect(list.fakes.some((f) => real.has(f.toLowerCase()))).toBe(false);
    for (const name of ['John', 'john', 'Peter', 'peter', 'Paris', 'Jack', 'michael', 'Michael']) expect(list.words).not.toContain(name);
    expect(list.words.every((w) => /^[\p{L}']+$/u.test(w))).toBe(true);
  });
});
