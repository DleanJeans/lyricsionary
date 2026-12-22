import { Platform } from 'react-native';

/** True when this APK has the navigation bar native module (older APKs don't, so the feature does nothing there) */
export function hasNavigationBar(): boolean {
  if (Platform.OS !== 'android') return false;
  return !!(globalThis as any).expo?.modules?.ExpoNavigationBar;
}

/** Hide or show the Android system navigation buttons (hidden ones come back with a swipe from the edge). */
export function setNavigationBarHidden(hidden: boolean): void {
  if (!hasNavigationBar()) return;
  try {
    const NavigationBar = require('expo-navigation-bar');
    NavigationBar.setVisibilityAsync(hidden ? 'hidden' : 'visible').catch(() => {});
    if (hidden) NavigationBar.setBehaviorAsync?.('overlay-swipe')?.catch?.(() => {});
  } catch {}
}
