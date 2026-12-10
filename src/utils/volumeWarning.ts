import { volumeWarning } from './volumeWarningRule';
import { NativeModules, Platform, ToastAndroid } from 'react-native';

let lastWarned = -Infinity;
let lastPlay = -Infinity;

/** Toast when the media volume is muted or very low. Does nothing if the native module isn't in this APK yet. */
export async function warnIfQuiet(): Promise<void> {
  const now = Date.now();
  const previousPlay = lastPlay;
  lastPlay = now;
  if (Platform.OS !== 'android') return;
  // Skip entirely on an APK built before the module was added (requiring it would log a linking error)
  if (!NativeModules.VolumeManager) return;
  try {
    const { VolumeManager } = require('react-native-volume-manager');
    const res = await VolumeManager.getVolume();
    const volume: number = typeof res === 'number' ? res : res.volume;
    const message = volumeWarning(volume, now, lastWarned, previousPlay);
    if (message) {
      lastWarned = now;
      ToastAndroid.show(message, ToastAndroid.LONG);
    }
  } catch {}
}
