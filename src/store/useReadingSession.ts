import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { countReading, goalReached, readSession, sessionMs, setSessionPaused, type ReadingSession } from '../utils/books/readingSession';
import { useBookSettings } from './useBookSettings';

/** The session still going, kept so a restart of the app doesn't lose it (per install, not synced) */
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
  /** Reads the session left when the app closed */
  load: () => Promise<void>;
  save: () => Promise<void>;
  /** The reader was in use for `elapsed` ms. False when that isn't reading time: paused, or on the summary */
  count: (elapsed: number, now: number) => boolean;
  togglePause: () => void;
  end: () => void;
  closeSummary: () => void;
  dismissGoal: () => void;
}

let loading: Promise<void> | null = null;

/** The book reader's session timer (LYR-357). usageTime counts it together with the Time card's Books time, so the two agree */
export const useReadingSession = create<ReadingSessionState>((set, get) => ({
  session: null,
  ended: null,
  reached: null,
  idle: false,

  setIdle: (idle) => {
    if (get().idle !== idle) set({ idle });
  },

  load: () =>
    (loading ??= AsyncStorage.getItem(READING_SESSION_KEY)
      .then((json) => {
        const saved = readSession(json, Date.now());
        const now = get().session;
        // What was counted before the load finished is kept
        if (saved && !get().ended) set({ session: now ? { ...saved, ms: saved.ms + now.ms, lastAt: now.lastAt } : saved });
      })
      .catch((e) => console.warn('Reading the reading session failed', e))),

  save: async () => {
    const { session } = get();
    await (session ? AsyncStorage.setItem(READING_SESSION_KEY, JSON.stringify(session)) : AsyncStorage.removeItem(READING_SESSION_KEY)).catch((e) =>
      console.warn('Saving the reading session failed', e),
    );
  },

  count: (elapsed, now) => {
    const { session, ended } = get();
    if (ended) return false;
    const next = countReading(session, elapsed, now);
    const goal = useBookSettings.getState().timerGoal;
    const sameSession = session?.startedAt === next.startedAt;
    if (sameSession && goalReached(session.ms, next.ms, goal)) set({ session: next, reached: goal });
    else set(sameSession ? { session: next } : { session: next, reached: null });
    return !next.paused;
  },

  togglePause: () => {
    const { session } = get();
    if (!session) return;
    set({ session: setSessionPaused(session, !session.paused, Date.now()) });
    void get().save();
  },

  end: () => {
    const { session } = get();
    if (!session) return;
    set({ session: null, reached: null, ended: { startedAt: session.startedAt, ms: sessionMs(session, Date.now()) } });
    void get().save();
  },

  closeSummary: () => set({ ended: null }),
  dismissGoal: () => set({ reached: null }),
}));
