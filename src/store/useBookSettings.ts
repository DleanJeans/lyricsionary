import { create } from 'zustand';
import { readPlatformSetting } from '../services/platformSettings';
import { persist } from '../services/storageWrites';
import { platformKey } from '../utils/platformKeys';
import { useStore } from './useStore';
import { bookSettingsFromLearn, clampBookFontSize, nextAnnotationGap, pickBookSettings, readBookSettings, type BookSettings } from '../utils/books/readSettings';

/** The Read screen's display settings (LYR-214), kept apart from Learn's */
export const BOOK_SETTINGS_KEY = '@lyricsionary_book_settings';

interface BookSettingsState extends BookSettings {
  loaded: boolean;
  /** Reads the saved settings once; the first time, Learn's values are the start */
  load: () => Promise<void>;
  set: (changes: Partial<BookSettings>) => void;
  toggle: (key: 'showEmoji' | 'showMeaning' | 'showIpa' | 'showIpaBrackets' | 'wideWordSpacing' | 'highlightNewWords' | 'quietKnownWords' | 'showMasteryLevelColors' | 'autoPlayAudio' | 'tapToHideMenus' | 'justifyText' | 'blurTranslation') => void;
  changeFontSize: (by: number) => void;
  cycleAnnotationGap: () => void;
}

const learnValues = () => {
  const s = useStore.getState();
  return {
    fontSize: s.fontSize,
    showEmoji: s.showEmoji,
    showMeaning: s.showMeaning,
    showIpa: s.showIpa,
    showIpaBrackets: s.showIpaBrackets,
    wideWordSpacing: s.wideWordSpacing,
    annotationGap: s.annotationGap,
    highlightNewWords: s.highlightNewWords,
    quietKnownWords: s.quietKnownWords,
    showMasteryLevelColors: s.showMasteryLevelColors,
    autoPlayAudio: s.autoPlayAudio,
  };
};

let loading: Promise<void> | null = null;

export const useBookSettings = create<BookSettingsState>((set, get) => ({
  ...bookSettingsFromLearn(learnValues()),
  loaded: false,

  load: () => {
    if (get().loaded) return Promise.resolve();
    loading ??= readPlatformSetting(BOOK_SETTINGS_KEY)
      .catch(() => null)
      .then((json) => set({ ...readBookSettings(json, learnValues()), loaded: true }))
      .finally(() => {
        loading = null;
      });
    return loading;
  },

  set: (changes) => {
    set(changes);
    persist(platformKey(BOOK_SETTINGS_KEY), () => JSON.stringify(pickBookSettings(get()))).catch((e) => console.warn('Saving book settings failed', e));
  },
  toggle: (key) => get().set({ [key]: !get()[key] }),
  changeFontSize: (by) => get().set({ fontSize: clampBookFontSize(get().fontSize + by) }),
  cycleAnnotationGap: () => get().set({ annotationGap: nextAnnotationGap(get().annotationGap) }),
}));
