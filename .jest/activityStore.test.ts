import { useStore } from '../src/store/useStore';
import { streakDay } from '../src/utils/wordQuiz';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
// uuid ships ES modules only, which Jest doesn't transform
vi.mock('uuid', () => ({ v4: () => 'id' }));

describe('activity in the store', () => {
  beforeEach(() => useStore.setState({ words: [], activity: {} }));
  const today = () => useStore.getState().activity[streakDay(Date.now())] ?? {};

  it('takes back a word saved and deleted the same day, and counts it again on undo', async () => {
    await useStore.getState().addOrUpdateWord('amour', 'French');
    expect(today().saved).toBe(1);
    const entry = useStore.getState().words[0];
    await useStore.getState().deleteWord(entry.id);
    expect(today().saved).toBe(0);
    await useStore.getState().restoreWord(entry);
    expect(today().saved).toBe(1);
  });

  it('keeps the count for a word saved on another day', async () => {
    useStore.setState({ words: [{ id: 'old', word: 'joie', language: 'French', pronunciation: '', contexts: [], lastLookedUp: 0, savedAt: 0 }] });
    await useStore.getState().deleteWord('old');
    expect(today().saved).toBeUndefined();
  });
});
