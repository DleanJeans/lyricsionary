import AsyncStorage from '@react-native-async-storage/async-storage';
import { platformKey } from '../utils/platformKeys';
import { persist } from './storageWrites';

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
