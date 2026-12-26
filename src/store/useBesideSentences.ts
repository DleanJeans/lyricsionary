import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { noteLoaded, noteLoadFailed, persist } from '../services/storageWrites';
import type { BookPlace } from '../types';
import type { BesideChoice, BesideRef } from '../utils/books/besideSentence';

/**
 * The version read beside a book, for the context Word Details opens with (LYR-237): the sentence of the version
 * matched to the tapped one, the sentences to pick another from, and the picks, kept by book, version and place.
 */
export const BESIDE_PICKS_KEY = '@lyricsionary_beside_sentence_picks';

/** What the reader knew about the version beside when a word of a book's sentence was tapped */
export interface BesideLookup {
  bookId: string;
  versionId: string;
  versionTitle: string;
  versionFlag: string;
  at: BookPlace;
  /** The tapped sentence of the book */
  sentence: string;
  /** The version's sentences the reader matched it to (none when no match was sure) */
  matched: BesideRef[];
  choices: BesideChoice[];
}

export type BesidePicks = Record<string, string>;

export const readBesidePicks = (json: string | null): BesidePicks => {
  try {
    const parsed = json ? JSON.parse(json) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === 'string' && v)) as BesidePicks;
  } catch {
    return {};
  }
};

/** Whether a context is the sentence the lookup is about */
export const isLookupSentence = (lookup: BesideLookup | null, bookId: string | undefined, at: BookPlace | undefined, context: string): lookup is BesideLookup =>
  !!lookup && !!at && lookup.bookId === bookId && lookup.at.chapter === at.chapter && lookup.at.paragraph === at.paragraph && lookup.at.sentence === at.sentence && lookup.sentence.trim() === context.trim();

interface State {
  lookup: BesideLookup | null;
  setLookup: (lookup: BesideLookup | null) => void;
  picks: BesidePicks;
  loaded: boolean;
  load: () => Promise<void>;
  /** Reads the picks again, e.g. after a sync brought another device's */
  reload: () => Promise<void>;
  setPick: (key: string, text: string) => void;
}

let loading: Promise<void> | null = null;

export const useBesideSentences = create<State>((set, get) => ({
  lookup: null,
  setLookup: (lookup) => set({ lookup }),
  picks: {},
  loaded: false,
  load: () => {
    if (get().loaded) return Promise.resolve();
    loading ??= AsyncStorage.getItem(BESIDE_PICKS_KEY)
      .then((json) => {
        noteLoaded(BESIDE_PICKS_KEY);
        return json;
      })
      .catch(() => {
        noteLoadFailed(BESIDE_PICKS_KEY);
        return null;
      })
      // Anything picked before the read finished stays
      .then((json) => set((s) => ({ picks: { ...readBesidePicks(json), ...s.picks }, loaded: true })))
      .finally(() => {
        loading = null;
      });
    return loading;
  },
  reload: async () => {
    const json = await AsyncStorage.getItem(BESIDE_PICKS_KEY).catch(() => null);
    set({ picks: readBesidePicks(json), loaded: true });
  },
  setPick: (key, text) => {
    set((s) => {
      const picks = { ...s.picks };
      if (text.trim()) picks[key] = text.trim();
      else delete picks[key];
      return { picks };
    });
    persist(BESIDE_PICKS_KEY, () => JSON.stringify(get().picks)).catch((e) => console.warn('Saving picked sentences failed', e));
  },
}));
