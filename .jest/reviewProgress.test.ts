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
import { saveReviewProgress, clearReviewProgress, loadReviewProgress } from '../src/utils/reviewProgress';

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
