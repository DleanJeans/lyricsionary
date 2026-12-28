import type { WordEntry } from '../src/types';
import { DEFAULT_REVIEW_PRIORITY, isReviewPriority, normalizeReviewPriority, prioritizeItems } from '../src/utils/reviewQuiz';
import { frequencyRank, hasVocabTest, vocabList } from '../src/utils/vocabTest';

const word = (id: string, text: string, language = 'French', extra: Partial<WordEntry> = {}): WordEntry => ({
  id, word: text, language, pronunciation: '', contexts: [{ context: `x ${text}`, definition: 'meaning' }], lastLookedUp: 0, ...extra,
});


describe('Review Prioritize: Most seen and Most common', () => {
  it('ranks French words by the vocabulary test frequency list, forms included', () => {
    expect(frequencyRank(word('1', 'est'))).toBe(2);
    expect(frequencyRank(word('2', 'Je'))).toBe(1);
    expect(frequencyRank(word('3', 'zzzzz'))).toBeUndefined();
    // A merged form higher on the list counts
    expect(frequencyRank(word('4', 'zzzzz', 'French', { forms: ['pas'] }))).toBe(3);
    // No list for Japanese
    expect(frequencyRank(word('10', 'the', 'English'))).toBeLessThan(5);
    // The halves subtitles split contractions into aren't words to ask about
    for (const stub of ['don', 'didn', 'doesn', 'isn', 've', 'll']) expect(vocabList('English')!.words).not.toContain(stub);
    expect(vocabList('English')!.words).toEqual(expect.arrayContaining(['know', 'colour', 'color']));
    expect(frequencyRank(word('5', 'です', 'Japanese'))).toBeUndefined();
  });

  it('puts the most common words first, words off the list and other languages after', () => {
    const items = [word('a', 'zzzzz', 'French', { savedAt: 3 }), word('b', 'です', 'Japanese', { savedAt: 2 }), word('c', 'pas'), word('d', 'de')];
    const ids = prioritizeItems(items.map((entry) => ({ entry })), { most: 'common', saved: 'newest' }).map((i) => i.entry.id);
    expect(ids).toEqual(['d', 'c', 'a', 'b']);
    // Missed with none missed: the saved date decides
    expect(prioritizeItems(items.map((entry) => ({ entry })), { most: 'missed', saved: 'newest' }).map((i) => i.entry.id).slice(0, 2)).toEqual(['a', 'b']);
  });

  it('turns kept checkboxes into one Prioritize Most choice', () => {
    // First version: common meant Seen
    expect(normalizeReviewPriority({ missed: false, common: true, saved: 'oldest' } as any)).toEqual({ most: 'seen', saved: 'oldest' });
    expect(normalizeReviewPriority({ missed: true, common: true, saved: 'newest' } as any)).toEqual({ most: 'missed', saved: 'newest' });
    // Checkboxes with Seen and Common: Missed wins, then Seen, then Common
    expect(normalizeReviewPriority({ missed: false, seen: false, common: true, saved: 'newest' } as any)).toEqual({ most: 'common', saved: 'newest' });
    expect(normalizeReviewPriority({ missed: false, seen: true, common: true, saved: 'newest' } as any)).toEqual({ most: 'seen', saved: 'newest' });
    expect(normalizeReviewPriority({ missed: false, seen: false, common: false, saved: 'newest' } as any)).toEqual({ most: 'missed', saved: 'newest' });
    expect(isReviewPriority({ missed: true, common: true, saved: 'oldest' })).toBe(true);
    expect(isReviewPriority({ most: 'common', saved: 'oldest' })).toBe(true);
    expect(isReviewPriority({ most: 'rare', saved: 'oldest' })).toBe(false);
    expect(normalizeReviewPriority({ most: 'seen', saved: 'oldest' })).toEqual({ most: 'seen', saved: 'oldest' });
    expect(DEFAULT_REVIEW_PRIORITY).toEqual({ most: 'missed', saved: 'newest' });
  });

  it('puts the picked one first: missed, or the most seen', () => {
    const missed = word('m', 'zzzzz', 'French', { savedAt: 1, quiz: { streak: 0, correct: 0, wrong: 1, lastWrongAt: Date.now() - 3 * 86400000, lastAnsweredAt: Date.now() - 3 * 86400000 } as any });
    const fresh = word('f', 'de', 'French', { savedAt: 5 });
    const order = (most: 'missed' | 'common') => prioritizeItems([fresh, missed].map((entry) => ({ entry })), { most, saved: 'newest' }).map((i) => i.entry.id);
    expect(order('missed')).toEqual(['m', 'f']);
    expect(order('common')).toEqual(['f', 'm']);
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

  it.each(['English', 'German', 'Italian', 'Spanish', 'Portuguese', 'Russian'])('%s list: 20,000 words or more, no names, made-up words not real', (language) => {
    expect(hasVocabTest(language)).toBe(true);
    const list = vocabList(language)!;
    // English goes on to 30,000, with hyphenated words
    const length = language === 'English' ? 30000 : 20000;
    expect(list.words).toHaveLength(length);
    expect(new Set(list.words.map((w) => w.toLowerCase())).size).toBe(length);
    expect(list.fakes.length).toBe(3000);
    const real = new Set(list.words.map((w) => w.toLowerCase()));
    expect(list.fakes.some((f) => real.has(f.toLowerCase()))).toBe(false);
    // English has john, peter and jack as words of their own
    const names = ['John', 'Peter', 'Paris', 'michael', 'Michael', ...(language === 'English' ? [] : ['john', 'peter', 'Jack'])];
    for (const name of names) expect(list.words).not.toContain(name);
    expect(list.words.every((w) => (language === 'English' ? /^[\p{L}'-]+$/u : /^[\p{L}']+$/u).test(w))).toBe(true);
  });
});
