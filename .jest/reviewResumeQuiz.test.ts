vi.mock('@react-native-async-storage/async-storage', () => {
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
import type { WordEntry } from '../src/types';
import { loadReviewState, quizFromSaved, restoreReviewItems, reviewSnapshot, saveReviewProgress, savedQuizOf, NO_PAST } from '../src/utils/reviewProgress';
import type { ReviewItem } from '../src/utils/reviewQuiz';
import fs from 'node:fs';

const entry = { id: 'a', word: 'che', language: 'Italian' } as WordEntry;
const built = { entry, kind: 'meaning', quiz: { options: ['how', 'even', 'two', 'that'], answerIndex: 3 }, typeId: 'meaning-ipa', ipa: '/ke/', target: { entry, answer: 'that' } } as unknown as ReviewItem;

describe('a review carried on after a reload keeps the quiz that was on screen (LYR-154)', () => {
  it('remembers the shown quiz whole and brings it back with its options', async () => {
    const snap = reviewSnapshot([built, { entry: { id: 'b' } as WordEntry }], [], {}, 0, NO_PAST);
    expect(snap.current?.quiz.options).toEqual(['how', 'even', 'two', 'that']);
    saveReviewProgress(snap);
    await new Promise((r) => setTimeout(r, 0));
    const loaded = (await loadReviewState())!;
    const words = [entry, { id: 'b', word: 'x' } as WordEntry];
    const build = vi.fn((e: WordEntry) => ({ entry: e, kind: 'meaning', quiz: { options: ['new'], answerIndex: 0 } }) as unknown as ReviewItem);
    const items = restoreReviewItems(loaded.ids, words, [], { types: loaded.types, current: loaded.current }, build);
    expect(items[0].quiz.options).toEqual(['how', 'even', 'two', 'that']);
    expect(items[0].restored).toBe(true);
    expect(items[0].target?.entry).toBe(entry);
    expect(build).toHaveBeenCalledTimes(1); // only the second word is built anew
  });

  it('builds the word again when the remembered quiz is for another word or its word is gone', () => {
    const saved = savedQuizOf(built)!;
    expect(quizFromSaved(saved, undefined)).toBeNull();
    expect(quizFromSaved(saved, { id: 'z' } as WordEntry)).toBeNull();
  });

  it('does not remember a whole-line typing quiz', () => {
    expect(savedQuizOf({ ...built, lineTyping: {} } as unknown as ReviewItem)).toBeUndefined();
  });

  it('a review carried on keeps its order, and does not hide its names by reporting the setup', () => {
    const src = fs.readFileSync(require('node:path').join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(src).toMatch(/resume && startSize\s*\? dueItems/);
    expect(src).toMatch(/!started && languages\.length > 1 && !props\.resume/);
    expect(src).toMatch(/listed\.restored\) return listed/);
  });
});
