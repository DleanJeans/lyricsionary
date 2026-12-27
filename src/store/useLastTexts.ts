import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist } from '../services/storageWrites';
import type { TextKind } from '../types';

/** The texts opened last (LYR-494), newest first: Learn, its switch and the app's start follow them. This device only */

export const LAST_TEXTS_KEY = '@lyricsionary_last_texts';
/** The mode the app was left in before LYR-494, read once to seed the list */
const OLD_APP_MODE_KEY = '@lyricsionary_app_mode';
const KEPT = 5;

export interface LastText {
  kind: TextKind;
  /** The song's, book's or snippet's own id */
  id: string;
  /** When it was opened */
  at: number;
}

interface Opened {
  id: string;
  lastOpenedAt?: number;
}

/** The list for a device that has none: the songs and books opened last; Books mode puts its latest book first */
export function seedLastTexts(songs: Opened[], books: Opened[], oldMode: string | null): LastText[] {
  const opened = (list: Opened[], kind: TextKind) => list.filter((t) => t.lastOpenedAt).map((t) => ({ kind, id: t.id, at: t.lastOpenedAt! }));
  const latest = [...opened(songs, 'song'), ...opened(books, 'book')].sort((a, b) => b.at - a.at);
  const book = oldMode === 'books' ? latest.find((t) => t.kind === 'book') : undefined;
  return (book ? [book, ...latest.filter((t) => t !== book)] : latest).slice(0, KEPT);
}

/** The list with a text just opened in front */
export const withOpened = (texts: LastText[], opened: LastText): LastText[] =>
  [opened, ...texts.filter((t) => t.kind !== opened.kind || t.id !== opened.id)].slice(0, KEPT);

interface LastTextsState {
  texts: LastText[];
  /** Once the saved songs and books are loaded, which seed a new list */
  load: (songs: Opened[], books: Opened[]) => Promise<void>;
  record: (kind: TextKind, id: string) => void;
  /** Drops the text opened last, so the app no longer starts on it: the way out of one that crashes (LYR-535) */
  forgetLatest: () => Promise<void>;
}

let loading: Promise<void> | null = null;

const save = (texts: LastText[]) => persist(LAST_TEXTS_KEY, () => JSON.stringify(texts)).catch((e) => console.warn('Saving the last texts failed', e));

export const useLastTexts = create<LastTextsState>((set, get) => ({
  texts: [],

  load: (songs, books) => (loading ??= (async () => {
    const json = await AsyncStorage.getItem(LAST_TEXTS_KEY);
    let saved: LastText[] | null = null;
    try {
      saved = json ? (JSON.parse(json) as LastText[]) : null;
    } catch (e) {
      console.warn('Failed to load the last texts', e);
    }
    if (saved) {
      // Anything opened while this was read stays in front
      set({ texts: get().texts.reduceRight(withOpened, saved) });
      return;
    }
    const texts = get().texts.reduceRight(withOpened, seedLastTexts(songs, books, await AsyncStorage.getItem(OLD_APP_MODE_KEY)));
    set({ texts });
    await save(texts);
  })().catch((e) => {
    loading = null;
    throw e;
  })),

  record: (kind, id) => {
    const texts = withOpened(get().texts, { kind, id, at: Date.now() });
    set({ texts });
    void save(texts);
  },

  forgetLatest: async () => {
    const texts = get().texts.slice(1);
    set({ texts });
    await save(texts);
  },
}));
