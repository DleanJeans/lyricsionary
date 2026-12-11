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
import { saveReviewProgress, clearReviewProgress, loadReviewProgress, loadReviewState } from '../src/utils/reviewProgress';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('review progress', () => {
  it('remembers the words still to ask and forgets them when cleared', async () => {
    saveReviewProgress(['a', 'b']);
    await flush();
    expect(await loadReviewProgress()).toEqual(['a', 'b']);
    clearReviewProgress();
    await flush();
    expect(await loadReviewProgress()).toBeNull();
  });
  it('drops a review left more than 12 hours ago', async () => {
    saveReviewProgress(['a']);
    await flush();
    expect(await loadReviewProgress(Date.now() + 13 * 60 * 60 * 1000)).toBeNull();
  });
});

describe('review progress count', () => {
  it('remembers how many words were already answered, so a reload keeps counting from them', async () => {
    saveReviewProgress(['b', 'c'], 18);
    await flush();
    expect(await loadReviewState()).toEqual({ ids: ['b', 'c'], done: 18 });
    expect(await loadReviewProgress()).toEqual(['b', 'c']);
  });
  it('counts none answered for a review saved without a count', async () => {
    saveReviewProgress(['a']);
    await flush();
    expect(await loadReviewState()).toEqual({ ids: ['a'], done: 0 });
  });
  it('the tab badge total matches the header: a missed word queued for a retry does not add to it', () => {
    const src: string = require('fs').readFileSync(require('path').join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(src).toMatch(/total: \(isRetry \? items\.length : plannedTotal\) \+ doneBefore, finished/);
  });
  it('the review screen saves the answered count and offsets its numbers by it', () => {
    const src: string = require('fs').readFileSync(require('path').join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    expect(src).toMatch(/saveReviewProgress\(toAsk\.split\(','\), doneBefore \+ askedBefore\)/);
    expect(src).toMatch(/`Review \$\{index \+ 1 \+ doneBefore\} of \$\{plannedTotal \+ doneBefore\}`/);
  });
});

describe('review screen wiring', () => {
  it('imports the progress helpers it calls', () => {
    const src: string = require('fs').readFileSync(require('path').join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
    for (const name of ['saveReviewProgress', 'clearReviewProgress']) {
      expect(src).toMatch(new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '../utils/reviewProgress'`));
    }
  });
});
