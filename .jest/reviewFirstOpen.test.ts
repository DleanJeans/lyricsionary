import { readFileSync } from 'node:fs';
import { dueReviewSetup, dueTotal, resetDueReviewSetup, reviewAsksSetup, setupOnly } from '../src/utils/dueReviewSetup';
import { canReview, dueWords, orderDueWords } from '../src/utils/reviewQuiz';
import type { WordEntry } from '../src/types';

const word = (id: string, language: string, lastAnsweredAt?: number): WordEntry =>
  ({
    id,
    word: id,
    language,
    pronunciation: '',
    contexts: [{ context: `a ${id} b`, definition: `meaning of ${id}` }],
    lastLookedUp: 0,
    ...(lastAnsweredAt !== undefined ? { quiz: { lastAnsweredAt } } : {}),
  }) as unknown as WordEntry;

const now = Date.UTC(2026, 11, 24, 3);
const words = [
  ...Array.from({ length: 12 }, (_, i) => word(`pt${i}`, 'portuguese', now - (i + 1) * 864e5 * 30)),
  ...Array.from({ length: 5 }, (_, i) => word(`fr${i}`, 'french')),
];
const state = { words, songs: [], excludedLanguages: [] as string[] };
const none = () => false;

describe('Learn > Review opens without building every due word (LYR-290)', () => {
  beforeEach(() => resetDueReviewSetup());

  it('counts the due words of each language and builds no quiz', () => {
    const due = dueWords(words, now, words).filter(canReview);
    const setup = dueReviewSetup(state, none, undefined, now);
    expect(due.length).toBeGreaterThan(5);
    expect(new Set(due.map((w) => w.language)).size).toBe(2);
    expect(setup.dueItems).toEqual([]);
    const expected: Record<string, number> = {};
    for (const w of due) expected[w.language] = (expected[w.language] ?? 0) + 1;
    expect(setup.dueTotals).toEqual(expected);
    expect(dueTotal(setup)).toBe(due.length);
  });

  it("puts a language's words in the order of every due word's order", () => {
    const due = dueWords(words, now, words).filter(canReview);
    const setup = dueReviewSetup(state, none, undefined, now);
    const all = orderDueWords(due, [], words);
    for (const language of Object.keys(setup.dueTotals)) {
      expect(setup.wordsForLanguage(language).map((w) => w.id)).toEqual(all.filter((w) => w.language === language).map((w) => w.id));
    }
  });

  it('leaves out excluded languages and words the filter skips', () => {
    const setup = dueReviewSetup(state, (l) => l === 'french', undefined, now);
    expect(Object.keys(setup.dueTotals)).not.toContain('french');
    resetDueReviewSetup();
    const onlyPt0 = dueReviewSetup(state, none, (w) => w.id === 'pt0', now);
    expect(dueTotal(onlyPt0)).toBeLessThanOrEqual(1);
  });

  it('is kept for a minute while the words stay the same, so the Review tap starts from the count shown', () => {
    const first = dueReviewSetup(state, none, undefined, now);
    expect(dueReviewSetup(state, none, undefined, now + 30_000)).toBe(first);
    expect(dueReviewSetup(state, none, undefined, now + 61_000)).not.toBe(first);
    const changed = { ...state, words: [...words] };
    expect(dueReviewSetup(changed, none, undefined, now + 61_500)).not.toBe(dueReviewSetup(state, none, undefined, now + 61_500));
  });

  it('always asks how many for a setup with no quiz built, even with one language, with that language ticked', () => {
    expect(reviewAsksSetup({ languages: 1, songsToggle: false, byLanguage: true, builtItems: 0 })).toBe(true);
    expect(setupOnly({ byLanguage: true, builtItems: 0 })).toBe(true);
    // The launch review with one language comes with its quizzes built and starts on them
    expect(reviewAsksSetup({ languages: 1, songsToggle: false, byLanguage: true, builtItems: 10 })).toBe(false);
    expect(reviewAsksSetup({ languages: 2, songsToggle: false, byLanguage: false, builtItems: 30 })).toBe(true);
  });

  it("doesn't build quizzes in the background for words the review never asks", () => {
    expect(readFileSync('src/navigation/reviewHost.ts', 'utf8')).not.toContain('buildRestInBackground');
    const learn = readFileSync('src/screens/LearnScreen.tsx', 'utf8');
    const reviewAllDue = learn.slice(learn.indexOf('const reviewAllDue'), learn.indexOf('const allDueStrip'));
    expect(reviewAllDue).toContain('startSongsReview');
    expect(reviewAllDue).toContain('afterPaint');
    expect(reviewAllDue).not.toMatch(/buildReviewItems|buildRestInBackground/);
    // Songs' review of every due word (Learn's Quiz, Review's Songs tab) starts from the counts only
    const source = readFileSync('src/navigation/reviewSource.ts', 'utf8');
    expect(source).toContain('dueReviewSetup');
    expect(source).not.toMatch(/buildReviewItems|buildRestInBackground/);
    // Quiz's tap shows that the review is being prepared, and Books' Review shows it until its setup is made
    expect(learn).toContain('<ReviewPreparing />');
    expect(readFileSync('src/screens/BookLearnScreen.tsx', 'utf8')).toContain('preparing={!review}');
  });
});
