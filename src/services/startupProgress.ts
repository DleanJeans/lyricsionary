import AsyncStorage from '@react-native-async-storage/async-storage';
import { STARTUP_PROGRESS_KEY, unfinishedStart, type StartupProgress } from '../utils/startupWatchdog';

/** The last start's progress when it never finished (it froze or was closed while loading) */
export async function loadUnfinishedStart(): Promise<StartupProgress | null> {
  try {
    return unfinishedStart(await AsyncStorage.getItem(STARTUP_PROGRESS_KEY));
  } catch {
    return null;
  }
}

/** Remembers the step the start is on, so a start that freezes there leaves it behind */
export function markStartupStep(step: string) {
  AsyncStorage.setItem(STARTUP_PROGRESS_KEY, JSON.stringify({ step, at: Date.now(), done: false })).catch(() => {});
}

/** The app opened: the next start is a normal one */
export function markStartupDone() {
  AsyncStorage.setItem(STARTUP_PROGRESS_KEY, JSON.stringify({ step: 'open', at: Date.now(), done: true })).catch(() => {});
}
