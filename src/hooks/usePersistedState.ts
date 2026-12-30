import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { noteLoaded, noteLoadFailed, persist } from '../services/storageWrites';

/** Every mounted hook by key, so two screens (or two sidebars) showing the same setting stay in step */
const listeners = new Map<string, Set<(json: string | null) => void>>();

/** Set but not in storage yet: a screen mounting now would read the value from before (LYR-610) */
const unsaved = new Map<string, string>();

const notify = (key: string, json: string | null) => listeners.get(key)?.forEach((l) => l(json));

/**
 * Reads these keys again into every hook showing them, e.g. after a cloud sync wrote new values.
 */
export async function reloadPersistedKeys(keys: string[]): Promise<void> {
  const watched = keys.filter((k) => listeners.get(k)?.size);
  if (!watched.length) return;
  const entries = await AsyncStorage.multiGet(watched);
  for (const [key, json] of entries) notify(key, json);
}

/** Calls back with a setting's value now, then with each change to it, before the screens showing it draw it */
export async function watchPersistedState<T>(key: string, isValid: (value: unknown) => value is T, onValue: (value: T) => void): Promise<void> {
  let changed = false;
  const apply = (json: string | null) => {
    if (json === null) return;
    try {
      const saved: unknown = JSON.parse(json);
      if (isValid(saved)) onValue(saved);
    } catch (e) {
      console.error(`Failed to read ${key}`, e);
    }
  };
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add((json) => {
    changed = true;
    apply(json);
  });
  const json = await AsyncStorage.getItem(key).catch(() => null);
  if (!changed) apply(json);
}

/** Sets a persisted value from outside a screen: every hook showing the key follows, mounted later or not */
export function setPersistedState<T>(key: string, value: T): Promise<void> {
  const json = JSON.stringify(value);
  notify(key, json);
  unsaved.set(key, json);
  // Through persist, so cloud sync hears of a change to a synced setting
  return persist(key, json)
    .catch((e) => console.error(`Failed to save ${key}`, e))
    .finally(() => {
      if (unsaved.get(key) === json) unsaved.delete(key);
    });
}

/**
 * useState that's saved to AsyncStorage under `key` and restored on the next app start, for small
 * screen preferences like a sort order. `isValid` drops saved values the screen no longer supports.
 * Every hook with the same key shares the value: setting it in one updates the others.
 */
export function usePersistedState<T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => value is T
): [T, (value: T) => void] {
  const [value, setValue] = useState(initial);
  // Set before the saved value finished loading (e.g. Words opened from the Top #n pill sets its view as it
  // mounts): the value loaded afterwards is older, so it doesn't overwrite the new one
  const setEarly = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const apply = (json: string | null) => {
      if (cancelled || json === null) return;
      try {
        const saved: unknown = JSON.parse(json);
        noteLoaded(key);
        if (isValid(saved)) setValue(saved);
      } catch (e) {
        noteLoadFailed(key);
        console.error(`Failed to read ${key}`, e);
      }
    };
    let set = listeners.get(key);
    if (!set) listeners.set(key, (set = new Set()));
    set.add(apply);
    AsyncStorage.getItem(key)
      .then((json) => {
        if (json === null) noteLoaded(key);
        if (!setEarly.current) apply(unsaved.get(key) ?? json);
      })
      .catch((e) => {
        noteLoadFailed(key);
        console.error(`Failed to load ${key}`, e);
      });
    return () => {
      cancelled = true;
      set.delete(apply);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = (next: T) => {
    setEarly.current = true;
    setValue(next);
    void setPersistedState(key, next);
  };

  return [value, update];
}
