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
import { loadReviewState, pastOf, reviewSnapshot, saveReviewProgress } from '../src/utils/reviewProgress';

declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const read = (file: string) => readFileSync(join(__dirname, '../src', file), 'utf8');

// LYR-671: "Can't speak right now" turns Bonus Speaking off for the rest of the review
describe("Can't speak right now", () => {
  const tries = [{ entry: { id: 'a', language: 'de' } }, { entry: { id: 'b', language: 'de' } }];

  it('is remembered with the running review, through a reload', async () => {
    saveReviewProgress(reviewSnapshot(tries, [true], {}, 1, { results: [], partials: {}, noSayBonus: true }));
    expect((await loadReviewState())?.noSayBonus).toBe(true);
    saveReviewProgress(reviewSnapshot(tries, [true], {}, 1));
    expect((await loadReviewState())?.noSayBonus).toBeUndefined();
  });

  it('offers no bonus card again, and drops the one showing', () => {
    const review = read('components/ReviewSession.tsx');
    expect(review).toMatch(/if \(correct && offersSay && !noSayBonus\)/);
    expect(review).toMatch(/correct && sayIt && \(sayIt\.said \|\| !noSayBonus\)/);
    expect(review).toMatch(/onCannotSpeak=\{cannotSpeak\}/);
    expect(read('components/SayItRow.tsx')).toMatch(/>Can't speak right now</);
  });

  it('is carried into a resumed review', () => {
    expect(pastOf({ ids: ['a'], types: [], results: [], partials: {}, noSayBonus: true }).noSayBonus).toBe(true);
    expect(read('navigation/reviewHandoff.ts')).toContain('past: pastOf(saved)');
    expect(readFileSync(join(__dirname, '../App.tsx'), 'utf8')).toContain('past: pastOf(saved)');
  });
});
