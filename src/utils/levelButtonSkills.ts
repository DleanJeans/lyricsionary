import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { SKILLS, type Skill } from './skills';

const KEY = '@lyricsionary_level_button_skills';

let chosen: Skill[] = ['meaning'];
const listeners = new Set<() => void>();

/** The skills a word card's 0/25/50/100% buttons set (Meaning only until changed in the sidebar) */
export const getLevelButtonSkills = () => chosen;

export const parseLevelButtonSkills = (value: unknown): Skill[] | null => {
  if (!Array.isArray(value)) return null;
  const skills = SKILLS.filter((s) => value.includes(s));
  return skills.length ? skills : null;
};

export function setLevelButtonSkills(skills: Skill[]) {
  const next = parseLevelButtonSkills(skills);
  if (!next) return;
  chosen = next;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch((e) => console.error('Failed to save level button skills', e));
}

let loading: Promise<void> | null = null;
export const loadLevelButtonSkills = () =>
  (loading ??= AsyncStorage.getItem(KEY)
    .then((json) => {
      const saved = json === null ? null : parseLevelButtonSkills(JSON.parse(json));
      if (saved) {
        chosen = saved;
        listeners.forEach((l) => l());
      }
    })
    .catch((e) => console.error('Failed to load level button skills', e)));

export function useLevelButtonSkills(): Skill[] {
  void loadLevelButtonSkills();
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getLevelButtonSkills
  );
}
