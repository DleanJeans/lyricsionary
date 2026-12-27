import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { WordContext } from '../types';
import { displayIpa } from './ipaList';
import { createListeners } from './listeners';
import type { WordsByDay } from './languageStreaks';
import { contextTranslation, type wordsOfTheDay } from './wordOfTheDay';

/**
 * What the sidebar's Today tab last showed (LYR-534): each language's words a day for the streaks, and the words of
 * the day for today and tomorrow. It's drawn from this until the sidebar is opened and the saved words are counted,
 * so it's there at once. Only this device's; counted again from the words, never a source of its own.
 */
const KEY = '@lyricsionary_today_cache';

export interface DayWordCard {
  language: string;
  word: string;
  emoji?: string;
  ipa: string;
  forms?: string[];
  context: WordContext;
  definition: string;
  song?: { id: string; name: string };
  translation: string | null;
}

export interface TodayCache {
  counts?: [string, [string, number][]][];
  /** By day ("2026-12-28") */
  cards?: Record<string, DayWordCard[]>;
}

/** The words of the day as their card draws them */
export function dayWordCards(
  picks: ReturnType<typeof wordsOfTheDay>,
  songs: Parameters<typeof contextTranslation>[0][]
): DayWordCard[] {
  return picks.map(({ language, pick: { entry, context, definition } }) => {
    const song = context.songId ? songs.find((s) => s?.id === context.songId) : undefined;
    const line = song && context.context?.trim() ? context.context : null;
    return {
      language,
      word: entry.word,
      emoji: context.emoji || entry.emoji,
      ipa: displayIpa(entry.pronunciation),
      forms: entry.forms,
      context,
      definition,
      song: line ? { id: song!.id, name: song!.songName } : undefined,
      // The translation saved with the word, or else the song's translation of the line, if it has one
      translation: line ? contextTranslation(song, line, context.translation) ?? null : null,
    };
  });
}

export const countsToCache = (counts: Map<string, WordsByDay>): TodayCache['counts'] =>
  [...counts].map(([language, days]) => [language, [...days]]);

export const countsFromCache = (counts: TodayCache['counts']): Map<string, WordsByDay> =>
  new Map((counts ?? []).map(([language, days]) => [language, new Map(days)]));

let cache: TodayCache = {};
let read = false;
const { subscribe, notify } = createListeners();

function load() {
  if (read) return;
  read = true;
  AsyncStorage.getItem(KEY)
    .then((json) => {
      if (!json) return;
      // What was counted while this was being read is newer
      cache = { ...JSON.parse(json), ...cache };
      notify();
    })
    .catch(() => {});
}

export const todayCache = () => cache;

export function saveTodayCache(part: TodayCache) {
  const keys = Object.keys(part) as (keyof TodayCache)[];
  if (keys.every((k) => JSON.stringify(part[k]) === JSON.stringify(cache[k]))) return;
  cache = { ...cache, ...part };
  notify();
  void AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => {});
}

const watch = (listener: () => void) => {
  load();
  return subscribe(listener);
};

export const useTodayCache = () => useSyncExternalStore(watch, todayCache, todayCache);
