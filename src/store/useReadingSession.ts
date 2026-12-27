import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { countReading, currentTimer, goalReached, mergeTimers, readTimer, sessionMs, setSessionPaused, timerText, type ReadingSession } from '../utils/books/readingSession';
import { deviceId } from '../services/deviceId';
import { notifyStored } from '../services/storageWrites';
import { useBookSettings } from './useBookSettings';

/** The session still going and the last End session, kept over restarts and synced between devices (LYR-556) */
export const READING_TIMER_KEY = '@lyricsionary_reading_timer';
/** Where the session was kept before it synced, read once on updating */
export const READING_SESSION_KEY = '@lyricsionary_reading_session';

interface ReadingSessionState {
  session: ReadingSession | null;
  /** The session just ended, while its summary shows */
  ended: { startedAt: number; ms: number } | null;
  /** The goal in minutes just reached, while its notice shows */
  reached: number | null;
  /** Nothing was touched for a while, so the time stands still until the next touch (LYR-443) */
  idle: boolean;
  setIdle: (idle: boolean) => void;
  /** When a session was last ended, here or on another device */
  endedAt: number;
  /** Reads the session left when the app closed */
  load: () => Promise<void>;
  /** Takes in what cloud sync just wrote to storage */
  reload: () => Promise<void>;
  save: () => Promise<void>;
  /** The reader was in use for `elapsed` ms. False when that isn't reading time: paused, or on the summary */
  count: (elapsed: number, now: number) => boolean;
  togglePause: () => void;
  end: () => void;
  closeSummary: () => void;
  dismissGoal: () => void;
}

let loading: Promise<void> | null = null;
/** This install's id, once read; what's counted before that is moved under it by the load */
let device = 'new';

const readStored = async () => readTimer((await AsyncStorage.getItem(READING_TIMER_KEY)) ?? (await AsyncStorage.getItem(READING_SESSION_KEY)));

/** The book reader's session timer (LYR-357). usageTime counts it together with the Time card's Books time, so the two agree */
export const useReadingSession = create<ReadingSessionState>((set, get) => ({
  session: null,
  ended: null,
  reached: null,
  idle: false,

  setIdle: (idle) => {
    if (get().idle !== idle) set({ idle });
  },

  endedAt: 0,

  load: () =>
    (loading ??= deviceId()
      .then(async (id) => {
        device = id;
        const stored = currentTimer(await readStored(), Date.now());
        const { session: now, ended } = get();
        if (ended) return;
        const saved = stored.session;
        if (!saved) return set({ endedAt: stored.endedAt, session: now && { ...now, parts: { [id]: now.ms } } });
        // What was counted before the load finished is kept
        const parts = saved.parts ?? { [id]: saved.ms };
        const session = now ? { ...saved, ms: saved.ms + now.ms, lastAt: now.lastAt, parts: { ...parts, [id]: (parts[id] ?? 0) + now.ms } } : { ...saved, parts };
        set({ endedAt: stored.endedAt, session });
      })
      .catch((e) => console.warn('Reading the reading session failed', e))),

  reload: async () => {
    await get().load();
    try {
      const stored = await readStored();
      const { session, endedAt, ended } = get();
      const now = Date.now();
      const merged = currentTimer(mergeTimers({ session, endedAt }, stored), now);
      set({ endedAt: merged.endedAt, ...(ended || timerText(merged) === timerText({ session, endedAt: merged.endedAt }) ? {} : { session: merged.session }) });
    } catch (e) {
      console.warn('Reading the synced reading session failed', e);
    }
  },

  save: async () => {
    const { session, endedAt } = get();
    if (!session && !endedAt) return;
    await AsyncStorage.setItem(READING_TIMER_KEY, timerText({ session, endedAt })).catch((e) => console.warn('Saving the reading session failed', e));
  },

  count: (elapsed, now) => {
    const { session, ended } = get();
    if (ended) return false;
    const next = countReading(session, elapsed, now, device);
    const goal = useBookSettings.getState().timerGoal;
    const sameSession = session?.startedAt === next.startedAt;
    if (sameSession && goalReached(session.ms, next.ms, goal)) set({ session: next, reached: goal });
    else set(sameSession ? { session: next } : { session: next, reached: null });
    return !next.paused;
  },

  togglePause: () => {
    const { session } = get();
    if (!session) return;
    set({ session: setSessionPaused(session, !session.paused, Date.now(), device) });
    void get().save().then(() => notifyStored(READING_TIMER_KEY));
  },

  end: () => {
    const { session } = get();
    if (!session) return;
    const now = Date.now();
    set({ session: null, reached: null, endedAt: now, ended: { startedAt: session.startedAt, ms: sessionMs(session, now) } });
    void get().save().then(() => notifyStored(READING_TIMER_KEY));
  },

  closeSummary: () => set({ ended: null }),
  dismissGoal: () => set({ reached: null }),
}));
