import AsyncStorage from '@react-native-async-storage/async-storage';
import { openProfile } from '../openProfile';
import { profilePrefix } from './rawStore';
import { MAIN_PROFILE } from '../types';

/**
 * AsyncStorage on the phone, for the open profile only (LYR-602). metro.config.js puts this in place of
 * @react-native-async-storage/async-storage in the whole app, so no code can reach another profile's data by
 * accident. The first profile's keys are the ones the app always used, untouched; an added profile's all start
 * with its prefix. Web: webAsyncStorage.ts, with a database for each profile.
 */

type Callback<T = void> = (error?: Error | null, result?: T) => void;

const prefix = async (): Promise<string> => {
  const id = await openProfile();
  return id === MAIN_PROFILE ? '' : profilePrefix(id);
};

/** The list of profiles and added profiles' data, which the first profile must not see among its own */
const isOthers = (key: string) => key.startsWith('@profile_') || key.startsWith('@profiles_');

function answer<T>(work: Promise<T>, callback?: Callback<T>): Promise<T> {
  if (callback) work.then((result) => callback(null, result), (e) => callback(e as Error));
  return work;
}

const Scoped = {
  /** Tells services/profiles that profiles are really kept apart in this build */
  profileScoped: true,
  getItem: (key: string, callback?: Callback<string | null>) => answer(prefix().then((p) => AsyncStorage.getItem(p + key)), callback),
  setItem: (key: string, value: string, callback?: Callback) => answer(prefix().then((p) => AsyncStorage.setItem(p + key, value)), callback),
  removeItem: (key: string, callback?: Callback) => answer(prefix().then((p) => AsyncStorage.removeItem(p + key)), callback),
  mergeItem: (key: string, value: string, callback?: Callback) => answer(prefix().then((p) => AsyncStorage.mergeItem(p + key, value)), callback),
  getAllKeys: (callback?: Callback<readonly string[]>) =>
    answer(
      prefix().then(async (p): Promise<readonly string[]> => {
        const keys = await AsyncStorage.getAllKeys();
        return p ? keys.filter((key) => key.startsWith(p)).map((key) => key.slice(p.length)) : keys.filter((key) => !isOthers(key));
      }),
      callback,
    ),
  multiGet: (keys: readonly string[], callback?: Callback<readonly [string, string | null][]>) =>
    answer(
      prefix().then(async (p): Promise<readonly [string, string | null][]> => {
        const entries = await AsyncStorage.multiGet(keys.map((key) => p + key));
        return entries.map(([key, value]) => [key.slice(p.length), value]);
      }),
      callback,
    ),
  multiSet: (pairs: readonly (readonly [string, string])[], callback?: Callback) =>
    answer(prefix().then((p) => AsyncStorage.multiSet(pairs.map(([key, value]) => [p + key, value]))), callback),
  multiRemove: (keys: readonly string[], callback?: Callback) => answer(prefix().then((p) => AsyncStorage.multiRemove(keys.map((key) => p + key))), callback),
  multiMerge: (pairs: readonly (readonly [string, string])[], callback?: Callback) =>
    answer(prefix().then((p) => AsyncStorage.multiMerge(pairs.map(([key, value]) => [p + key, value]))), callback),
  /** Only the open profile's */
  clear: (callback?: Callback) => answer(Scoped.getAllKeys().then((keys) => Scoped.multiRemove(keys)), callback),
  flushGetRequests() {},
};

export default Scoped;
