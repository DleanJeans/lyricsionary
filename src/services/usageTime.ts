import { useEffect, useState } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useReadingSession } from '../store/useReadingSession';
import { useStore } from '../store/useStore';
import { navigationRef } from '../navigation/navigationRef';
import { addLanguageUsage, addUsage, idleAfter, languageTotals, studyKindOf, usageTotals, type KindUsageLog, type LanguageUsageLog, type StudyKind, type UsageLog } from '../utils/usageTime';
import { mergeUsage } from './sync/records';

// Per install, so it's left out of exports and imports (see DEVICE_ONLY_KEYS in backup.ts)
export const USAGE_KEY = '@lyricsionary_usage_time';
export const LANGUAGE_USAGE_KEY = '@lyricsionary_usage_languages';
export const KIND_USAGE_KEY = '@lyricsionary_usage_kinds';
const SAVE_EVERY_MS = 60_000;
const TICK_MS = 5_000;

let log: UsageLog = {};
let loaded: Promise<void> | null = null;
/** When the app became active; null while it's in the background */
let activeSince: number | null = null;

let languageLog: LanguageUsageLog = {};
let kindLog: KindUsageLog = {};
let languageDirty = false;
let studyKind: StudyKind | null = null;
/** Set by Learn while it shows a song's lyrics, not a review or Write */
let lyricsShown = false;
/** The language being studied: the open song's, the review's or the looked up word's */
let studyLanguage: string | null = null;
let lastTouch = 0;
let lastTick = 0;

export function setStudyLanguage(language: string | null | undefined) {
  if (language) studyLanguage = language;
}

export function setLyricsShown(shown: boolean) {
  lyricsShown = shown;
}

/** Called on every touch: only stores the time, so nothing re-renders */
export function markTouched() {
  lastTouch = Date.now();
}

/** The book reader is opened or come back to: that's a touch, and its session starts or goes on at once (LYR-357) */
export function markReading() {
  markTouched();
  tickLanguage();
}

/** Merges the saved logs into the ones in memory, keeping the larger time for each day (and language) */
const readSaved = () =>
  Promise.all([AsyncStorage.getItem(USAGE_KEY), AsyncStorage.getItem(LANGUAGE_USAGE_KEY), AsyncStorage.getItem(KIND_USAGE_KEY)])
    .then(([raw, rawLanguages, rawKinds]) => {
      if (rawKinds) kindLog = mergeUsage(kindLog as Record<string, unknown>, JSON.parse(rawKinds)) as KindUsageLog;
      const saved = raw ? (JSON.parse(raw) as UsageLog) : {};
      // Anything counted before the load finished is kept
      for (const [day, ms] of Object.entries(saved)) if (typeof ms === 'number') log[day] = Math.max(log[day] ?? 0, ms);
      const savedLanguages = rawLanguages ? (JSON.parse(rawLanguages) as LanguageUsageLog) : {};
      for (const [day, languages] of Object.entries(savedLanguages)) {
        for (const [language, ms] of Object.entries(languages ?? {})) {
          const current = (languageLog[day] ??= {});
          if (typeof ms === 'number') current[language] = Math.max(current[language] ?? 0, ms);
        }
      }
    })
    .catch(() => {});

const load = () => (loaded ??= readSaved());

/** Takes in what cloud sync just wrote to storage, so the next save doesn't overwrite it */
export async function reloadUsage() {
  await load();
  await readSaved();
  languageDirty = false;
}

/** Adds the time since the last tick to the language being studied, when the screen was touched lately */
function tickLanguage() {
  const now = Date.now();
  const elapsed = now - lastTick;
  lastTick = now;
  studyKind = studyKindOf(navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined, lyricsShown, studyKind);
  if (activeSince === null || now - lastTouch > idleAfter(studyKind)) return;
  const counted = Math.min(elapsed, TICK_MS * 2);
  // The reader's session counts with it, so Books time and the session agree; a paused one stops both
  if (studyKind === 'books' && !useReadingSession.getState().count(counted, now)) return;
  if (!studyLanguage) return;
  languageLog = addLanguageUsage(languageLog, studyLanguage, counted, now);
  if (studyKind) kindLog = { ...kindLog, [studyKind]: addLanguageUsage(kindLog[studyKind] ?? {}, studyLanguage, counted, now) };
  languageDirty = true;
}

/** Moves the time since the app went active into the log and saves it */
async function flush(keepCounting: boolean) {
  const now = Date.now();
  if (activeSince !== null) {
    log = addUsage(log, activeSince, now);
    activeSince = keepCounting ? now : null;
  }
  await useReadingSession.getState().load();
  await useReadingSession.getState().save();
  await load();
  await AsyncStorage.setItem(USAGE_KEY, JSON.stringify(log)).catch(() => {});
  if (languageDirty) {
    languageDirty = false;
    await AsyncStorage.setItem(LANGUAGE_USAGE_KEY, JSON.stringify(languageLog)).catch(() => {});
    await AsyncStorage.setItem(KIND_USAGE_KEY, JSON.stringify(kindLog)).catch(() => {});
  }
}

/** Counts the time the app is in the foreground; saved every minute and when it goes to the background */
export function useUsageTracker() {
  useEffect(() => {
    void load();
    void useReadingSession.getState().load();
    const onChange = (state: AppStateStatus) => {
      if (state === 'active') {
        activeSince ??= Date.now();
        // Coming back to the app is a touch, and the time away isn't counted
        lastTick = Date.now();
        markReading();
      } else void flush(false);
    };
    if (AppState.currentState === 'active') activeSince ??= Date.now();
    const subscription = AppState.addEventListener('change', onChange);
    const timer = setInterval(() => {
      if (activeSince !== null) void flush(true);
    }, SAVE_EVERY_MS);
    // Opening a song makes its language the one being studied
    const setFromSong = (id: string | null) => {
      if (!id) return;
      setStudyLanguage(useStore.getState().songs.find((s) => s.id === id)?.originalLanguages?.[0]);
    };
    setFromSong(useStore.getState().currentSongId);
    const unsubscribe = useStore.subscribe((state, prev) => {
      if (state.currentSongId !== prev.currentSongId) setFromSong(state.currentSongId);
    });
    lastTick = Date.now();
    const languageTimer = setInterval(tickLanguage, TICK_MS);
    // On web, scrolling with the wheel and keys touch nothing
    const inputs = Platform.OS === 'web' && typeof document !== 'undefined' ? (['wheel', 'keydown'] as const) : [];
    inputs.forEach((type) => document.addEventListener(type, markTouched, { passive: true, capture: true }));
    return () => {
      subscription.remove();
      unsubscribe();
      clearInterval(timer);
      clearInterval(languageTimer);
      inputs.forEach((type) => document.removeEventListener(type, markTouched, { capture: true }));
    };
  }, []);
}

/** Time in the app today and over the last 7 days, including the stretch still running */
export function useUsageTime() {
  const read = () => usageTotals(activeSince !== null ? addUsage(log, activeSince, Date.now()) : log, Date.now());
  const [totals, setTotals] = useState(read);
  useEffect(() => {
    let alive = true;
    void load().then(() => alive && setTotals(read()));
    const timer = setInterval(() => setTotals(read()), 15_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return totals;
}

const readLanguages = () => {
  const now = Date.now();
  const books = languageTotals(kindLog.books ?? {}, now);
  const lyrics = languageTotals(kindLog.lyrics ?? {}, now);
  const of = (totals: typeof books, language: string) => totals.find((t) => t.language === language) ?? { today: 0, week: 0 };
  return languageTotals(languageLog, now).map((l) => ({ ...l, books: of(books, l.language), lyrics: of(lyrics, l.language) }));
};

/** Time per language today and over the last 7 days, the most time first, with its time in books and lyrics */
export function useLanguageUsage() {
  const [totals, setTotals] = useState(readLanguages);
  useEffect(() => {
    let alive = true;
    void load().then(() => alive && setTotals(readLanguages()));
    const timer = setInterval(() => setTotals(readLanguages()), 15_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return totals;
}
