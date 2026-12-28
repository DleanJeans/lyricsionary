import AsyncStorage from '@react-native-async-storage/async-storage';
import { flushPendingQuizSaves } from '../../utils/pendingQuizSaves';
import { markStartupDone } from '../startupProgress';
import { flushWrites } from '../storageWrites';
import { syncDone } from '../sync/cloudSync';
import { saveTime } from '../usageTime';
import { removeProfile } from './list';
import { restartInto } from './leave';
import { openProfile } from './openProfile';
import { MAIN_PROFILE } from './types';

/** Whether this build keeps profiles apart at all (metro.config.js); without that nothing about them is offered */
export const canUseProfiles = (AsyncStorage as unknown as { profileScoped?: boolean }).profileScoped === true;

/** A sync still going gets this long to finish; one cut off is made up by the next, as when the app is closed */
const SYNC_WAIT_MS = 4000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Opens another profile (LYR-602): saves what's under way, then restarts the app. The running app never changes
 * profile itself, so nothing it still holds or saves can reach the other one. Throws when the app can't restart; it
 * then opens in the other profile the next time.
 */
export async function switchProfile(id: string): Promise<void> {
  if (!canUseProfiles || id === (await openProfile())) return;
  await flushPendingQuizSaves();
  await saveTime().catch(() => {});
  await flushWrites();
  await Promise.race([syncDone(), wait(SYNC_WAIT_MS)]);
  // Restarting now isn't a start that froze
  markStartupDone();
  await restartInto(id);
}

/** Removes an added profile; the open one gives way to the first profile */
export async function removeAndLeave(id: string): Promise<void> {
  const open = await openProfile();
  await removeProfile(id);
  if (id === open) await switchProfile(MAIN_PROFILE);
}
