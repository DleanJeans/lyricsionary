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
import fs from 'node:fs';
import path from 'node:path';
import { persist, writesDone } from '../src/services/storageWrites';
import type { WordEntry } from '../src/types';
import { loadReviewState, restoreReviewItems, resumedAnswerOf, reviewSnapshot, reviewWritesDone, saveReviewProgress, NO_PAST, type SavedAnswer } from '../src/utils/reviewProgress';
import type { ReviewItem } from '../src/utils/reviewQuiz';
import { resumedLineWords, SAY_LINE_TYPE, sayLineWords, type SavedSayLine, type SayItState } from '../src/utils/sayLine';
import { lineAnswerChanges } from '../src/utils/wordQuiz';

const LINE = 'Je veux marcher ce soir';
const now = Date.parse('2026-12-26T05:00:00Z');
const word = (w: string) => ({ id: w, word: w, language: 'French', lastLookedUp: 0, contexts: [{ context: LINE, definition: w }] }) as unknown as WordEntry;
const saved = [word('veux'), word('marcher')];
const finder = (words: WordEntry[]) => (text: string) => words.find((w) => w.word === text);
const strip = (words: ReturnType<typeof sayLineWords>): SavedSayLine['words'] => words.map(({ entry, ...w }) => w);

describe('a reload keeps the bonus Speaking quiz and Say the whole line as they were (LYR-417)', () => {
  const opened = sayLineWords(LINE, finder(saved), now, new Set(['veux']));
  const line: SavedSayLine = { opened: now, words: strip(opened), said: [0, 2], earned: [2], tries: 1 };

  it('comes back with the review: hints, words said, the open line and how far it got', async () => {
    const quiz = { options: ['want', 'eat'], answerIndex: 0 };
    const shown = { entry: saved[0], kind: 'meaning', quiz, line: LINE, typeId: 'meaning' } as unknown as ReviewItem;
    const sayIt: SayItState = { hints: ['ipa'], said: true, earned: 20, others: ['soir'], lineOpen: true, line };
    const answer: SavedAnswer = { correct: true, state: { quiz, chosen: 0 }, sayIt };
    saveReviewProgress(reviewSnapshot([shown], [true], {}, 0, NO_PAST, undefined, answer));
    await reviewWritesDone();
    const loaded = (await loadReviewState())!;
    const [item] = restoreReviewItems(loaded.ids, saved, [], { types: loaded.types, current: loaded.current });
    expect(resumedAnswerOf(item)?.sayIt).toEqual(JSON.parse(JSON.stringify(sayIt)));
  });

  it('keeps the points the words had when the line opened, though saying them has started their rest since', () => {
    const after = saved.map((w) => (w.id === 'marcher' ? { ...w, ...lineAnswerChanges(w, SAY_LINE_TYPE, true, now) } : w));
    const fresh = sayLineWords(LINE, finder(after), now + 1000, new Set(['veux']));
    expect(fresh[2].points).toBeLessThan(opened[2].points);
    const back = resumedLineWords(fresh, line)!;
    expect(back.map((w) => w.points)).toEqual(opened.map((w) => w.points));
    expect(back.map((w) => w.bonus)).toEqual(opened.map((w) => w.bonus));
    // With the word as it's saved now
    expect(back[2].entry).toBe(after[1]);
  });

  it('starts the line over when it splits into other words now', () => {
    expect(resumedLineWords(opened, undefined)).toBeNull();
    expect(resumedLineWords(sayLineWords('Je veux dormir ce soir', finder(saved), now), line)).toBeNull();
    expect(resumedLineWords(opened.slice(1), line)).toBeNull();
  });

  it('waits for the points being written, without hurrying them', async () => {
    const order: string[] = [];
    void persist('@k', () => (order.push('written'), 'v'));
    const done = writesDone().then(() => order.push('done'));
    order.push('asked');
    await done;
    expect(order).toEqual(['asked', 'written', 'done']);
    await writesDone();
  });

  it('is wired up, and a restored panel waits for a tap', () => {
    const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src/components', f), 'utf8');
    const review = read('ReviewSession.tsx');
    expect(review).toMatch(/pickSwitched: !!resumed\.answer\.pickSwitched, sayIt: resumed\.answer\.sayIt, sayItSaved: resumed\.answer\.sayIt/);
    expect(review).toMatch(/question\?\.sayItSaved \? \{ sayIt: question\.sayItSaved \}/);
    // Kept only once the points are written, so a reload never shows points that were lost
    expect(review).toMatch(/\.then\(writesDone\)\s*\.then\(\(\) => \{\s*if \(!latest\) return;[\s\S]{0,200}onQuizStateChange\?\.\(\);/);
    expect(review).toMatch(/sayItRecorded\.current = flushPendingQuizSaves\(\)\.then\(\(\) => useStore\.getState\(\)\.recordSayIt\(/);
    // Closed with the X, it stays closed
    expect(review).toMatch(/onOpen=\{\(open\) => setSayIt\(\(was\) => \(was \? \{ \.\.\.was, lineOpen: open, line: undefined \} : was\)\)\}/);
    const panel = read('SayLine.tsx');
    expect(panel).toMatch(/new Set<number>\(resumed\?\.earned\)/);
    // It starts only for a press: the one that opened the panel (LYR-595) or a tap on a missed word (LYR-596), never a restored one
    expect(panel.match(/speech\.listen\(/g)).toHaveLength(2);
    expect(panel).toMatch(/if \(solo\?\.on\) speech\.listen\(\)/);
    expect(panel).toMatch(/useState<\{ i: number; on: boolean \} \| null>\(null\)/);
    expect(panel).toMatch(/takeStart\?\.\(\) && speech\.mode === 'recognizer'\) speech\.listen\(\)/);
    expect(read('SayItRow.tsx')).not.toMatch(/speech\.listen\(/);
  });
});
