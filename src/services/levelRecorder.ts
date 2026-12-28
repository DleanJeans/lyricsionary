import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { setPersistedState } from '../hooks/usePersistedState';
import { useStore } from '../store/useStore';
import { isLevelHistory, LEVEL_HISTORY_KEY, recordLevelDay, rebuildLevelHistory, restateLevelHistory, type LevelHistory } from '../utils/levelHistory';

/** Set once this device has counted its kept days again with every point counting (LYR-593) */
const RECOUNTED_KEY = '@lyricsionary_level_history_recounted';
/** After the app has opened, so counting doesn't slow its start */
const START_MS = 5000;
/** How long after a word changes the day is counted again; changes meanwhile are counted together */
const RECORD_MS = 60 * 1000;

let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;

/** Keeps today's word counts, first rebuilding the days before from the words' answers when none are kept */
export async function recordLevels(now = Date.now()): Promise<void> {
  const { words, knownBatches } = useStore.getState();
  if (!words.length) return;
  try {
    const json = await AsyncStorage.getItem(LEVEL_HISTORY_KEY);
    const saved: unknown = json ? JSON.parse(json) : {};
    const kept: LevelHistory = isLevelHistory(saved) ? saved : {};
    const recounted = !!(await AsyncStorage.getItem(RECOUNTED_KEY));
    let before = kept;
    if (!Object.keys(kept).length) before = rebuildLevelHistory(words, knownBatches, now);
    else if (!recounted) before = restateLevelHistory(kept, rebuildLevelHistory(words, knownBatches, now));
    const next = recordLevelDay(before, words, knownBatches, now);
    if (next !== kept) await setPersistedState(LEVEL_HISTORY_KEY, next);
    if (!recounted) await AsyncStorage.setItem(RECOUNTED_KEY, '1');
  } catch (e) {
    console.error('Failed to keep the day\u2019s word counts', e);
  }
}

function flush() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  void recordLevels();
}

/** Counts each language's words once a day changes them, for the growth graphs (LYR-432) */
export function startLevelRecorder(): void {
  if (started) return;
  started = true;
  timer = setTimeout(flush, START_MS);
  useStore.subscribe((state, prev) => {
    if (state.words !== prev.words && !timer) timer = setTimeout(flush, RECORD_MS);
  });
  AppState.addEventListener('change', (state) => state !== 'active' && flush());
}
