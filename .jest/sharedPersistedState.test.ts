import AsyncStorage from '@react-native-async-storage/async-storage';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

// Run the hook outside React: state is a box per call, effects run at once
const boxes: { value: unknown }[] = [];
vi.mock('react', () => ({
  useState: (initial: unknown) => {
    const box = { value: initial };
    boxes.push(box);
    return [initial, (v: unknown) => (box.value = v)];
  },
  useEffect: (effect: () => void) => effect(),
  useRef: (initial: unknown) => ({ current: initial }),
}));

import { reloadPersistedKeys, setPersistedState, usePersistedState } from '../src/hooks/usePersistedState';
import { flushWrites } from '../src/services/storageWrites';
import { SYNCED_KEYS } from '../src/services/sync/records';

const isGoals = (v: unknown): v is Record<string, number> => !!v && typeof v === 'object';
const KEY = '@lyricsionary_streak_goals';
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('streak goals', () => {
  beforeEach(async () => {
    boxes.length = 0;
    await AsyncStorage.clear();
  });

  it('sync to the cloud with the other settings', () => {
    expect(SYNCED_KEYS).toContain('streak_goals');
    expect(SYNCED_KEYS).toContain('hidden_streaks');
    // The overall daily goal is gone: each language's streak goal is the daily goal
    expect(SYNCED_KEYS).not.toContain('daily_goal');
  });

  it('set in one sidebar show in the other, so its old copy cannot write 10 back', async () => {
    const [, setA] = usePersistedState(KEY, {}, isGoals);
    usePersistedState(KEY, {}, isGoals);
    await tick();
    setA({ french: 5 });
    expect(boxes[1].value).toEqual({ french: 5 });
    await flushWrites();
    expect(JSON.parse((await AsyncStorage.getItem(KEY))!)).toEqual({ french: 5 });
  });

  it('read again after a sync pulls new goals', async () => {
    usePersistedState(KEY, {}, isGoals);
    await tick();
    await AsyncStorage.setItem(KEY, JSON.stringify({ german: 20 }));
    await reloadPersistedKeys([KEY]);
    expect(boxes[0].value).toEqual({ german: 20 });
  });

  it('show in a screen that was mounting as they were set, before they are saved (LYR-610)', async () => {
    const saving = setPersistedState(KEY, { russian: 10 });
    // Drawn with what there was before, and listening only now
    usePersistedState(KEY, {}, isGoals);
    await tick();
    expect(boxes[0].value).toEqual({ russian: 10 });
    await flushWrites();
    await saving;
    await AsyncStorage.setItem(KEY, JSON.stringify({ german: 20 }));
    await reloadPersistedKeys([KEY]);
    expect(boxes[0].value).toEqual({ german: 20 });
  });

  it('keep a value set before the saved one loaded (Words opened from the Top #n pill)', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ german: 20 }));
    const [, set] = usePersistedState(KEY, {}, isGoals);
    set({ french: 3 });
    await tick();
    await tick();
    expect(boxes[0].value).toEqual({ french: 3 });
  });
});
