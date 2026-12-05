import { NativeModules, Platform, ToastAndroid } from 'react-native';

const LOW = 0.15;
const COOLDOWN_MS = 60_000;
let lastWarned = 0;

/** Toast when the media volume is muted or very low. Does nothing if the native module isn't in this APK yet. */
export async function warnIfQuiet(): Promise<void> {
  if (Platform.OS !== 'android' || Date.now() - lastWarned < COOLDOWN_MS) return;
  // Skip entirely on an APK built before the module was added (requiring it would log a linking error)
  if (!NativeModules.VolumeManager) return;
  try {
    const { VolumeManager } = require('react-native-volume-manager');
    const res = await VolumeManager.getVolume();
    const volume: number = typeof res === 'number' ? res : res.volume;
    if (volume <= 0) {
      lastWarned = Date.now();
      ToastAndroid.show('Device sound is muted', ToastAndroid.LONG);
    } else if (volume < LOW) {
      lastWarned = Date.now();
      ToastAndroid.show('Device sound is very low', ToastAndroid.LONG);
    }
  } catch {}
}
