import AsyncStorage from '@react-native-async-storage/async-storage';
import { platformKey } from '../utils/platformKeys';
import { noteLoaded, noteLoadFailed, persist } from './storageWrites';

/**
 * The saved text of a setting kept per platform (LYR-300). The first time the web finds none of its own, it
 * takes a copy of what both platforms shared until then, so nothing changes until a setting is changed.
 */
export async function readPlatformSetting(key: string): Promise<string | null> {
  const own = platformKey(key);
  const saved = await AsyncStorage.getItem(own);
  if (saved !== null || own === key) return saved;
  const shared = await AsyncStorage.getItem(key);
  if (shared !== null) persist(own, shared).catch((e) => console.warn('Saving settings failed', e));
  return shared;
}

/*
 * Display settings are kept per device (phones and monitors differ in size). They're saved under a `_device`
 * key, which cloud sync never sends (a backup file carries it). The synced key they used to be in is what a
 * device without its own starts from, and still carries the settings that aren't about the screen.
 */
export const LEARN_SETTINGS_KEY = '@lyricsionary_learn_settings';
export const BOOK_SETTINGS_KEY = '@lyricsionary_book_settings';

/** The settings in each that aren't about the screen, so they stay the same on every device */
export const SHARED_SETTINGS: Record<string, readonly string[]> = {
  [LEARN_SETTINGS_KEY]: ['autoPlayAudio', 'portugueseVariant'],
  [BOOK_SETTINGS_KEY]: ['autoPlayAudio', 'listenRate', 'listenSpeeds', 'listenPause', 'listenVersion', 'listenNextChapter', 'timerGoal', 'timerFace'],
};

export const deviceKey = (key: string): string => `${platformKey(key)}_device`;

const parse = (json: string | null): Record<string, unknown> => {
  try {
    const value = json ? JSON.parse(json) : null;
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
};

const pick = (from: Record<string, unknown>, fields: readonly string[]) =>
  Object.fromEntries(fields.filter((f) => from[f] !== undefined).map((f) => [f, from[f]]));

// The synced text as last read or written, so a shared setting is saved without this device's screen settings
const lastShared: Record<string, Record<string, unknown>> = {};

/** Gives this device its own copy of the display settings, if it has none and there's something to start from */
export async function keepDeviceSettings(key: string): Promise<{ own: string | null; shared: string | null }> {
  const saved = await AsyncStorage.getItem(deviceKey(key));
  const shared = await readPlatformSetting(key);
  if (saved !== null || shared === null) return { own: saved, shared };
  persist(deviceKey(key), shared).catch((e) => console.warn('Saving settings failed', e));
  return { own: shared, shared };
}

/** This device's display settings, with the shared settings as they were last synced */
export async function readDisplaySettings(key: string): Promise<string | null> {
  const { own, shared } = await keepDeviceSettings(key);
  lastShared[key] = parse(shared);
  if (own === null) return null;
  return JSON.stringify({ ...parse(own), ...pick(lastShared[key], SHARED_SETTINGS[key]) });
}

/** Whether the settings could be read: when not, the defaults mustn't be saved over them (LYR-476) */
export function noteDisplaySettings(key: string, ok: boolean): void {
  const note = ok ? noteLoaded : noteLoadFailed;
  note(deviceKey(key));
  note(platformKey(key));
}

/** Saves all the settings for this device, and the shared ones to the synced key when one of them changed */
export function writeDisplaySettings(key: string, all: () => object, changes: object): Promise<unknown> {
  const fields = SHARED_SETTINGS[key];
  const writes = [persist(deviceKey(key), () => JSON.stringify(all()))];
  if (fields.some((f) => f in changes)) {
    writes.push(
      persist(platformKey(key), () => {
        lastShared[key] = { ...lastShared[key], ...pick(all() as Record<string, unknown>, fields) };
        return JSON.stringify(lastShared[key]);
      }),
    );
  }
  return Promise.all(writes);
}
