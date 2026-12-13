declare const require: (path: string) => any;
declare const __dirname: string;
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      setItem: async (k: string, v: string) => void store.set(k, v),
      getItem: async (k: string) => store.get(k) ?? null,
      removeItem: async (k: string) => void store.delete(k),
    },
  };
});
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WordEntry } from '../src/types';
import {
  saveReviewProgress,
  clearReviewProgress,
  loadReviewProgress,
  loadReviewState,
  reviewSnapshot,
  pastAndNow,
  restoreReviewItems,
  NO_PAST,
  type SavedReview,
} from '../src/utils/reviewProgress';
import { resumedReviewItem, type ReviewItem } from '../src/utils/reviewQuiz';

const flush = () => new Promise((r) => setTimeout(r, 0));
const saved = (ids: string[], results: boolean[] = [], extra: Partial<SavedReview> = {}): SavedReview => ({ ids, types: ids.map(() => undefined), results, partials: {}, ...extra });
const src = (): string => require('fs').readFileSync(require('path').join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');

describe('review progress', () => {
  it('remembers the words still to ask and forgets them when cleared', async () => {
    saveReviewProgress(saved(['a', 'b']));
    await flush();
    expect(await loadReviewProgress()).toEqual(['a', 'b']);
    clearReviewProgress();
    await flush();
    expect(await loadReviewProgress()).toBeNull();
  });
  it('drops a review left more than 12 hours ago', async () => {
    saveReviewProgress(saved(['a']));
    await flush();
    expect(await loadReviewProgress(Date.now() + 13 * 60 * 60 * 1000)).toBeNull();
  });
});

describe('LYR-72: a restart keeps the wrong answers on the bar', () => {
  it('remembers each answer, right, wrong or partly right, and the quiz types still to ask', async () => {
    saveReviewProgress(saved(['c', 'd'], [true, false, true], { types: ['meaning', 'lyric'], partials: { 2: 'close' } }));
    await flush();
    expect(await loadReviewState()).toEqual({ ids: ['c', 'd'], types: ['meaning', 'lyric'], results: [true, false, true], partials: { 2: 'close' } });
  });
  it('reads a review saved before the answers were kept as that many right ones', async () => {
    await AsyncStorage.setItem('@lyricsionary_review_progress', JSON.stringify({ ids: ['b'], done: 2, savedAt: Date.now() }));
    expect(await loadReviewState()).toEqual({ ids: ['b'], types: [undefined], results: [true, true], partials: {} });
  });
  it('the snapshot puts the answers from before the reload first, then the ones asked since, and lists the rest', () => {
    const tries = ['a', 'b', 'c', 'd'].map((id, i) => ({ entry: { id } as WordEntry, typeId: i % 2 ? 'lyric' : 'meaning' }));
    const past = { results: [true, false], partials: { 0: 'hinted' as const } };
    // Two answered (the second wrong, the first partly right), the third shown but not answered
    expect(reviewSnapshot(tries, [true, false], { 0: 'close' }, 2, past)).toEqual({
      ids: ['c', 'd'],
      types: ['meaning', 'lyric'],
      results: [true, false, true, false],
      partials: { 0: 'hinted', 2: 'close' },
    });
  });
  it('the snapshot leaves out answers to the retries of missed words', () => {
    const tries = ['a', 'b'].map((id) => ({ entry: { id } as WordEntry }));
    expect(reviewSnapshot(tries, [false, true, true], {}, 3, NO_PAST).results).toEqual([false, true]);
    expect(reviewSnapshot(tries, [false, true, true], {}, 3, NO_PAST).ids).toEqual([]);
  });
  it('the bar shows the earlier answers as they were, then this part’s', () => {
    expect(pastAndNow({ results: [false, true], partials: { 1: 'close' } }, [true, false], { 0: 'hinted' })).toEqual({
      results: [false, true, true, false],
      partials: { 1: 'close', 2: 'hinted' },
    });
  });
  it('the review screen draws its bar from the earlier answers, not from a count filled in as right', () => {
    expect(src()).toMatch(/const bar = pastAndNow\(earlier, answers, partials\)/);
    expect(src()).not.toMatch(/Array<boolean>\(doneBefore\)\.fill\(true\)/);
  });
});

describe('LYR-72: a restart keeps the review’s count', () => {
  let nextId = 0;
  const word = (text: string, definition: string, line = '', extra: Partial<WordEntry> = {}): WordEntry => ({
    id: String(++nextId),
    word: text,
    language: 'fr',
    pronunciation: '',
    contexts: [{ context: line, definition, songId: 's1', translation: line ? `translated ${text}` : undefined }],
    lastLookedUp: 0,
    ...extra,
  });
  const others = [word('chat', 'cat'), word('chien', 'dog'), word('maison', 'house')];

  it('makes one quiz for each remembered word, in order, leaving out words no longer saved', () => {
    const a = word('amour', 'love', 'Mon amour');
    const b = word('cœur', 'heart', 'Mon cœur bat');
    const built: string[] = [];
    const fake = ((entry: WordEntry, type?: string) => (built.push(`${entry.id}:${type}`), { entry, typeId: type } as ReviewItem)) as typeof resumedReviewItem;
    const items = restoreReviewItems([b.id, 'gone', a.id], [a, b, ...others], [], { types: ['lyric', 'meaning', undefined] }, fake);
    expect(items.map((i) => i.entry.id)).toEqual([b.id, a.id]);
    expect(built).toEqual([`${b.id}:lyric`, `${a.id}:undefined`]);
  });
  it('asks a remembered word the quiz type it was going to be asked as', () => {
    const fresh = word('amour', 'love', 'Mon amour');
    const all = [fresh, ...others];
    expect(resumedReviewItem(fresh, 'lyric', all, [])?.typeId).toBe('lyric');
    expect(resumedReviewItem(fresh, undefined, all, [])?.typeId).toBe('meaning');
    // A whole-line quiz's type isn't one a single word is asked as: the word's own next quiz instead
    expect(resumedReviewItem(fresh, 'line-listen', all, [])?.typeId).toBe('meaning');
  });
  it('restores every remembered word, so 20 stays 20', () => {
    const due = Array.from({ length: 6 }, (_, i) => word(`mot${i}`, `word ${i}`, `Le mot${i} ici`));
    const items = restoreReviewItems(due.map((w) => w.id), [...due, ...others], []);
    expect(items).toHaveLength(6);
  });
});

describe('LYR-72: a finished or new round does not come back after a restart', () => {
  it('a new round (more words, back to setup, a count, a quiz type) counts from its own first word', () => {
    expect(src().match(/setEarlier\(NO_PAST\)/g)?.length).toBe(4);
  });
  it('going back to setup forgets the review, so a restart shows the setup', () => {
    expect(src()).toMatch(/const chooseAgain = \(\) => \{\n\s*\/\/[^\n]*\n\s*if \(inline && !preview\) clearReviewProgress\(\);/);
  });
  it('a review carried on after a restart goes back to the usual setup', () => {
    expect(src()).toMatch(/if \(props\.resume\) return <LanguageReview \{\.\.\.props\} skills=\{getHostedReview\(\)\?\.skills\} onChoose=\{setupAfterResume\} \/>/);
  });
  it('the tab badge total matches the header: a missed word queued for a retry does not add to it', () => {
    expect(src()).toMatch(/total: \(isRetry \? items\.length : plannedTotal\) \+ doneBefore, finished/);
  });
});

describe('review screen wiring', () => {
  it('imports the progress helpers it calls', () => {
    for (const name of ['saveReviewProgress', 'clearReviewProgress', 'reviewSnapshot', 'pastAndNow']) {
      expect(src()).toMatch(new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '../utils/reviewProgress'`));
    }
  });
});
