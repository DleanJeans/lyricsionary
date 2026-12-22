import AsyncStorage from '@react-native-async-storage/async-storage';
import { createStartupProgress, STARTUP_PROGRESS_KEY, unfinishedStart, type StartupProgress } from '../utils/startupWatchdog';

/** The last start's progress when it never finished (it froze or was closed while loading) */
export async function loadUnfinishedStart(): Promise<StartupProgress | null> {
  try {
    return unfinishedStart(await AsyncStorage.getItem(STARTUP_PROGRESS_KEY));
  } catch {
    return null;
  }
}

const progress = createStartupProgress((p) => {
  AsyncStorage.setItem(STARTUP_PROGRESS_KEY, JSON.stringify(p)).catch(() => {});
});

/** Remembers the step the start is on, so a start that freezes there leaves it behind */
export function markStartupStep(step: string) {
  progress.mark(step);
}

/** The app opened: the next start is a normal one */
export function markStartupDone() {
  progress.done();
}

/** The app went to the background while it was still opening: not a start that froze (LYR-230) */
export function markStartupLeft() {
  progress.left();
}

/** An error took the crash screen while the app was still opening: not a start that froze (LYR-232) */
export function markStartupCrashed() {
  progress.crashed();
}
