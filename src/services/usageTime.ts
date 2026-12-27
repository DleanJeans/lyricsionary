import { useEffect, useState } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { READING_TIMER_KEY, useReadingSession } from '../store/useReadingSession';
import { useStore } from '../store/useStore';
import { navigationRef } from '../navigation/navigationRef';
import { isReadingAloud, lastTouchedAt, markTouched } from '../utils/inUse';
import { SESSION_TICK_MS } from '../utils/books/readingSession';
import { addLanguageUsage, addUsage, countedTime, isIdle, languageTotals, studyKindOf, sumUsage, usageSourcesText, usageTotals, type DeviceUsage, type KindUsageLog, type LanguageUsageLog, type StudyKind, type UsageLog, type UsageSources } from '../utils/usageTime';
import { mergeUsage } from './sync/records';
import { loadFailed, noteLoaded, noteLoadFailed, notifyStored } from './storageWrites';
import { deviceId } from './deviceId';

// Left out of exports and imports (see DEVICE_ONLY_KEYS in backup.ts)
/** Each device's own time, synced and added up (LYR-556). The three keys below are only read since */
export const USAGE_DEVICES_KEY = '@lyricsionary_usage_devices';
export const USAGE_KEY = '@lyricsionary_usage_time';
export const LANGUAGE_USAGE_KEY = '@lyricsionary_usage_languages';
export const KIND_USAGE_KEY = '@lyricsionary_usage_kinds';
const SAVE_EVERY_MS = 60_000;
/** While reading, the time goes to the other devices this often, not with every save */
const SHARE_EVERY_MS = 5 * 60_000;
/** Less than this counted since the last share isn't worth a sync on leaving the app */
const SHARE_AT_LEAST_MS = 30_000;
/** Short, so the idle limits and the reading session's clock are right to the second */
const TICK_MS = SESSION_TICK_MS;

/** This device's time, and everyone else's as last synced */
let own: Required<DeviceUsage> = { all: {}, languages: {}, kinds: {} };
let others: UsageSources = {};
/** Counted since the time was last sent to the other devices */
let unshared = 0;
let sharedAt = 0;
let loaded: Promise<void> | null = null;
/** The app is in the foreground */
let active = false;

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

const sources = async (): Promise<UsageSources> => ({ ...others, [await deviceId()]: own });
const totals = () => sumUsage({ ...others, own });

/** Merges the saved time into what's in memory, keeping the larger for each device, day and language */
const readSaved = () =>
  Promise.all([deviceId(), ...[USAGE_DEVICES_KEY, USAGE_KEY, LANGUAGE_USAGE_KEY, KIND_USAGE_KEY].map((key) => AsyncStorage.getItem(key))])
    .then(([id, rawDevices, raw, rawLanguages, rawKinds]) => {
      const parse = (text: string | null) => (text ? JSON.parse(text) : {});
      const { [id as string]: mine = {}, ...rest } = parse(rawDevices) as UsageSources;
      // Time from before devices were told apart was already merged between them, so it's kept as one
      const before = { all: parse(raw) as UsageLog, languages: parse(rawLanguages) as LanguageUsageLog, kinds: parse(rawKinds) as KindUsageLog };
      // Anything counted before the load finished is kept
      own = mergeUsage(own, mine) as Required<DeviceUsage>;
      others = mergeUsage(mergeUsage(others, rest), { before }) as UsageSources;
      noteLoaded(USAGE_KEY);
    })
    // Not saved over until a read works (LYR-476)
    .catch(() => noteLoadFailed(USAGE_KEY));

const load = () => (loaded ??= readSaved());

/** Takes in what cloud sync just wrote to storage, so the next save doesn't overwrite it */
export async function reloadUsage() {
  await load();
  await readSaved();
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
  own.all = addUsage(own.all, from, from + counted);
  unshared += counted;
  // The reader's session counts with it, so Books time and the session agree; a paused one stops both
  if (studyKind === 'books' && !useReadingSession.getState().count(counted, now)) return;
  if (!studyLanguage) return;
  own.languages = addLanguageUsage(own.languages, studyLanguage, counted, now);
  if (studyKind) own.kinds = { ...own.kinds, [studyKind]: addLanguageUsage(own.kinds[studyKind] ?? {}, studyLanguage, counted, now) };
  if (studyKind === 'books' && now - sharedAt >= SHARE_EVERY_MS) void shareTime();
}

/** Saves what's been counted */
export async function saveTime() {
  await useReadingSession.getState().load();
  await useReadingSession.getState().save();
  await load();
  if (loadFailed(USAGE_KEY)) await readSaved();
  if (loadFailed(USAGE_KEY)) return;
  await AsyncStorage.setItem(USAGE_DEVICES_KEY, usageSourcesText(await sources(), Date.now())).catch(() => {});
}

/** Tells cloud sync there's time to send. Called without waiting, so leaving the app sends it in the same go */
export function shareTime() {
  if (unshared < SHARE_AT_LEAST_MS) return;
  unshared = 0;
  sharedAt = Date.now();
  // Sync saves the time itself before it reads it
  notifyStored(USAGE_DEVICES_KEY);
  notifyStored(READING_TIMER_KEY);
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
        shareTime();
        void saveTime();
      }
    };
    if (AppState.currentState === 'active') active = true;
    const subscription = AppState.addEventListener('change', onChange);
    const timer = setInterval(() => {
      if (active) void saveTime();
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
    sharedAt = lastTick;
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
  const read = () => usageTotals(totals().all, Date.now());
  const [shown, setShown] = useState(read);
  useEffect(() => {
    let alive = true;
    void load().then(() => alive && setShown(read()));
    const timer = setInterval(() => setShown(read()), 15_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return shown;
}

const readLanguages = () => {
  const now = Date.now();
  const { languages, kinds } = totals();
  const books = languageTotals(kinds.books ?? {}, now);
  const lyrics = languageTotals(kinds.lyrics ?? {}, now);
  const of = (totals: typeof books, language: string) => totals.find((t) => t.language === language) ?? { today: 0, week: 0 };
  return languageTotals(languages, now).map((l) => ({ ...l, books: of(books, l.language), lyrics: of(lyrics, l.language) }));
};

/** Time per language today and over the last 7 days, the most time first, with its time in books and lyrics */
export function useLanguageUsage() {
  const [shown, setShown] = useState(readLanguages);
  useEffect(() => {
    let alive = true;
    void load().then(() => alive && setShown(readLanguages()));
    const timer = setInterval(() => setShown(readLanguages()), 15_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return shown;
}
