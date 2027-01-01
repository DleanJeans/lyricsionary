import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { create } from 'zustand';
import { isNewerThanInstall, pickLatestApk, RELEASES_URL, type ApkRelease } from '../utils/newApk';

/** GitHub limits how often it can be asked, and the badges ask each time they show up */
const CHECK_INTERVAL_MS = 10 * 60 * 1000;
let lastCheckedAt = 0;

/** A newer APK than the installed one, else null (LYR-668) */
export const useApkStore = create<{ release: ApkRelease | null }>(() => ({ release: null }));

/** `force` asks GitHub even if it was asked a moment ago */
export async function checkNewApk(force = false): Promise<void> {
  // Only the preview APK has releases: the iPhone app shares its update channel but can't install one
  if (Platform.OS !== 'android' || __DEV__ || Updates.channel !== 'preview') return;
  if (!force && Date.now() - lastCheckedAt < CHECK_INTERVAL_MS) return;
  lastCheckedAt = Date.now();
  try {
    // Loaded here, not at the top: an APK without the native module must not crash on an update
    const Application = await import('expo-application');
    const installedAt = await Application.getLastUpdateTimeAsync();
    const response = await fetch(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) return;
    const latest = pickLatestApk(await response.json());
    useApkStore.setState({ release: latest && isNewerThanInstall(latest, installedAt) ? latest : null });
  } catch {
    // Offline: ask again the next time
    lastCheckedAt = 0;
  }
}

/** Whether a newer APK is out, asked when a badge shows up and when the app comes back to the front */
export function useNewApk(): boolean {
  const available = useApkStore((s) => s.release != null);
  useEffect(() => {
    checkNewApk();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkNewApk();
    });
    return () => subscription.remove();
  }, []);
  return available;
}
