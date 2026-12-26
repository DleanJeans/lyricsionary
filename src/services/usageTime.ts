import { useEffect, useState } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useReadingSession } from '../store/useReadingSession';
import { useStore } from '../store/useStore';
import { navigationRef } from '../navigation/navigationRef';
import { isReadingAloud, lastTouchedAt, markTouched } from '../utils/inUse';
import { SESSION_TICK_MS } from '../utils/books/readingSession';
import { addLanguageUsage, addUsage, countedTime, isIdle, languageTotals, studyKindOf, usageTotals, type KindUsageLog, type LanguageUsageLog, type StudyKind, type UsageLog } from '../utils/usageTime';
import { mergeUsage } from './sync/records';
import { loadFailed, noteLoaded, noteLoadFailed } from './storageWrites';

// Per install, so it's left out of exports and imports (see DEVICE_ONLY_KEYS in backup.ts)
export const USAGE_KEY = '@lyricsionary_usage_time';
export const LANGUAGE_USAGE_KEY = '@lyricsionary_usage_languages';
export const KIND_USAGE_KEY = '@lyricsionary_usage_kinds';
const SAVE_EVERY_MS = 60_000;
/** Short, so the idle limits and the reading session's clock are right to the second */
const TICK_MS = SESSION_TICK_MS;

let log: UsageLog = {};
let loaded: Promise<void> | null = null;
/** The app is in the foreground */
let active = false;

let languageLog: LanguageUsageLog = {};
let kindLog: KindUsageLog = {};
let languageDirty = false;
let studyKind: StudyKind | null = null;
/** Set by Learn while it shows a song's lyrics, not a review or Write */
let lyricsShown = false;
/** The language being studied: the open song's, the review's or the looked up word's */
let studyLanguage: string | null = null;
let lastTick = 0;

export { markTouched };

export function setStudyLanguage(language: string | null | undefined) {
  if (language) studyLanguage = language;
}

export function setLyricsShown(shown: boolean) {
  lyricsShown = shown;
}

/** The book reader is opened or come back to: that's a touch, and its session starts or goes on at once (LYR-357) */
export function markReading() {
  markTouched();
  tick();
  // The tick has little or nothing to count yet, so the session is started here
  if (studyKind === 'books') useReadingSession.getState().count(0, Date.now());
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
      noteLoaded(USAGE_KEY);
    })
    // Not saved over until a read works (LYR-476)
    .catch(() => noteLoadFailed(USAGE_KEY));

const load = () => (loaded ??= readSaved());

/** Takes in what cloud sync just wrote to storage, so the next save doesn't overwrite it */
export async function reloadUsage() {
  await load();
  await readSaved();
  languageDirty = false;
}

/** Adds the time since the last tick to the Total and the language being studied, without the idle part of it */
function tick() {
  const now = Date.now();
  const from = lastTick;
  lastTick = now;
  studyKind = studyKindOf(navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined, lyricsShown, studyKind);
  if (studyKind === 'books') useReadingSession.getState().setIdle(isIdle(now, lastTouchedAt(), studyKind, isReadingAloud()));
  const counted = active ? countedTime(from, now, lastTouchedAt(), studyKind, isReadingAloud()) : 0;
  if (!counted) return;
  log = addUsage(log, from, from + counted);
  // The reader's session counts with it, so Books time and the session agree; a paused one stops both
  if (studyKind === 'books' && !useReadingSession.getState().count(counted, now)) return;
  if (!studyLanguage) return;
  languageLog = addLanguageUsage(languageLog, studyLanguage, counted, now);
  if (studyKind) kindLog = { ...kindLog, [studyKind]: addLanguageUsage(kindLog[studyKind] ?? {}, studyLanguage, counted, now) };
  languageDirty = true;
}

/** Saves what's been counted */
async function flush() {
  await useReadingSession.getState().load();
  await useReadingSession.getState().save();
  await load();
  if (loadFailed(USAGE_KEY)) await readSaved();
  if (loadFailed(USAGE_KEY)) return;
  await AsyncStorage.setItem(USAGE_KEY, JSON.stringify(log)).catch(() => {});
  if (languageDirty) {
    languageDirty = false;
    await AsyncStorage.setItem(LANGUAGE_USAGE_KEY, JSON.stringify(languageLog)).catch(() => {});
    await AsyncStorage.setItem(KIND_USAGE_KEY, JSON.stringify(kindLog)).catch(() => {});
  }
}

/** Counts the time the app is in use in the foreground; saved every minute and when it goes to the background */
export function useUsageTracker() {
  useEffect(() => {
    void load();
    void useReadingSession.getState().load();
    const onChange = (state: AppStateStatus) => {
      if (state === 'active') {
        // Coming back isn't a touch, so a visit just to take a screenshot adds nothing; the time away isn't counted either
        active = true;
        lastTick = Date.now();
      } else {
        tick();
        active = false;
        void flush();
      }
    };
    if (AppState.currentState === 'active') active = true;
    const subscription = AppState.addEventListener('change', onChange);
    const timer = setInterval(() => {
      if (active) void flush();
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
    const tickTimer = setInterval(tick, TICK_MS);
    // On web, the wheel and keys touch nothing, and neither does a click in a dialog, which is outside the app's view
    const inputs = Platform.OS === 'web' && typeof document !== 'undefined' ? (['wheel', 'keydown', 'pointerdown'] as const) : [];
    inputs.forEach((type) => document.addEventListener(type, markTouched, { passive: true, capture: true }));
    return () => {
      subscription.remove();
      unsubscribe();
      clearInterval(timer);
      clearInterval(tickTimer);
      inputs.forEach((type) => document.removeEventListener(type, markTouched, { capture: true }));
    };
  }, []);
}

/** Time in the app today and over the last 7 days */
export function useUsageTime() {
  const read = () => usageTotals(log, Date.now());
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
