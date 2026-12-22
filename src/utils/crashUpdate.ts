import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { isWebUpdateAvailable } from './webUpdate';
import { DARK_RELOAD } from './darkReload';

export type CrashUpdateResult = 'reloading' | 'none' | 'unavailable' | 'failed';

export interface UpdatesLike {
  checkForUpdateAsync: () => Promise<{ isAvailable: boolean }>;
  fetchUpdateAsync: () => Promise<unknown>;
  reloadAsync: (options?: typeof DARK_RELOAD) => Promise<unknown>;
}

/**
 * Looks for an update from the crash screen and reloads into it. Kept free of the store and navigation
 * (they may be what crashed). Old APKs without a working expo-updates answer 'unavailable', never throw.
 */
export async function downloadUpdateFromCrash(opts: {
  web?: boolean;
  updates?: UpdatesLike;
  isWebUpdateAvailable?: () => Promise<boolean>;
  reloadWeb?: () => void;
} = {}): Promise<CrashUpdateResult> {
  const web = opts.web ?? Platform.OS === 'web';
  try {
    if (web) {
      if (!(await (opts.isWebUpdateAvailable ?? isWebUpdateAvailable)())) return 'none';
      (opts.reloadWeb ?? (() => window.location.reload()))();
      return 'reloading';
    }
    const updates = opts.updates ?? (Updates as unknown as UpdatesLike);
    if (!updates || typeof updates.checkForUpdateAsync !== 'function') return 'unavailable';
    if (!(await updates.checkForUpdateAsync()).isAvailable) return 'none';
    await updates.fetchUpdateAsync();
    await updates.reloadAsync(DARK_RELOAD);
    return 'reloading';
  } catch {
    return 'failed';
  }
}

export const CRASH_UPDATE_TEXT: Record<CrashUpdateResult, string> = {
  reloading: 'Updating…',
  none: 'No update available',
  unavailable: 'Updates unavailable in this build',
  failed: 'Update failed. Try again',
};
