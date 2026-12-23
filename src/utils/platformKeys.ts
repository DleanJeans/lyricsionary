/**
 * Display settings are kept apart for the web and the phone app (LYR-300). Told by `document`, not react-native's
 * Platform, so the pure book and sync code that reads this stays free of react-native.
 */
export const isWeb = (): boolean => typeof document !== 'undefined';

/** The storage key a display setting is saved under here; the web's has its own, synced beside the app's */
export const platformKey = (key: string): string => (isWeb() ? `${key}_web` : key);
