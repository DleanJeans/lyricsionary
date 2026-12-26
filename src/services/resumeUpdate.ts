import * as Updates from 'expo-updates';
import { Platform, TextInput } from 'react-native';
import { getHostedReview } from '../navigation/reviewHost';
import { useReimports } from '../store/useReimports';
import { useStore } from '../store/useStore';
import { reloadForUpdate } from '../utils/otaResume';
import { afterUpdateDownload, shouldCheckOnResume } from '../utils/resumeUpdate';
import { isWebUpdateAvailable } from '../utils/webUpdate';
import { flushWrites } from './storageWrites';
import { flushPendingQuizSaves } from '../utils/pendingQuizSaves';

let lastCheckAt = Date.now();
let checking = false;

function isTyping(): boolean {
  if (Platform.OS === 'web') {
    const el = document.activeElement as HTMLElement | null;
    return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }
  return !!TextInput.State.currentlyFocusedInput?.();
}

/** Called when the app comes back to the front (phone background, or the web tab shown again) */
export async function checkUpdateOnResume() {
  const now = Date.now();
  if (checking || __DEV__ || !shouldCheckOnResume({ lastCheckAt, now })) return;
  checking = true;
  lastCheckAt = now;
  try {
    const web = Platform.OS === 'web';
    if (web) {
      if (!(await isWebUpdateAvailable())) return;
    } else {
      if (!(await Updates.checkForUpdateAsync()).isAvailable) return;
      await Updates.fetchUpdateAsync();
    }
    // Applied on next launch (LYR-191), auto reload off, or a review or typing going on: the sidebar shows one
    // update button instead of restarting under the person
    const { applyUpdatesOnNextLaunch, autoUpdateOnResume } = useStore.getState();
    const action = afterUpdateDownload({
      applyOnNextLaunch: applyUpdatesOnNextLaunch,
      autoReload: autoUpdateOnResume,
      // A restart under a book reimport would end it while it writes (LYR-475)
      reviewRunning: !!getHostedReview() || Object.keys(useReimports.getState().parts).length > 0,
      typing: isTyping(),
    });
    if (action === 'wait') {
      useStore.getState().setUpdateReady(true);
      return;
    }
    if (web) {
      await flushPendingQuizSaves();
      await flushWrites();
      window.location.reload();
    } else await reloadForUpdate();
  } catch (e) {
    console.warn('Update check on resume failed', e);
  } finally {
    checking = false;
  }
}
