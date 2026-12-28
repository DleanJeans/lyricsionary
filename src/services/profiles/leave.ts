import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { DARK_RELOAD } from '../../utils/darkReload';
import { flushWrites } from '../storageWrites';
import { clearNotifications } from './notifications';
import { markOpen, openProfile } from './openProfile';
import { MAIN_PROFILE } from './types';

export const inAddedProfile = (): Promise<boolean> =>
  openProfile().then(
    (id) => id !== MAIN_PROFILE,
    () => false,
  );

/** Restarts the app in a profile, once what's under way is saved. The running app stays in the one it's in */
export async function restartInto(id: string): Promise<void> {
  await flushWrites();
  await markOpen(id);
  await clearNotifications();
  if (Platform.OS === 'web') {
    // Not the page that's open: its song or word is this profile's
    window.location.assign('/');
    return;
  }
  await Updates.reloadAsync(DARK_RELOAD);
}

/** From the crash screen: back to the first profile */
export const leaveToFirstProfile = (): Promise<void> => restartInto(MAIN_PROFILE).catch((e) => console.error('Leaving the profile failed', e));
