import { create } from 'zustand';
import { BOOK_SETTINGS_KEY, noteDisplaySettings, readDisplaySettings, writeDisplaySettings } from '../services/platformSettings';
import { useStore } from './useStore';
import { bookSettingsFromLearn, clampBookFontSize, nextAnnotationGap, pickBookSettings, readBookSettings, type BookSettings } from '../utils/books/readSettings';

// The Read screen's display settings (LYR-214) are kept apart from Learn's
export { BOOK_SETTINGS_KEY };

interface BookSettingsState extends BookSettings {
  loaded: boolean;
  /** Reads the saved settings once; the first time, Learn's values are the start */
  load: () => Promise<void>;
  /** Reads them again, after a sync brought the synced ones */
  reload: () => Promise<void>;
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
    framePadding: s.framePadding,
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
    loading ??= readDisplaySettings(BOOK_SETTINGS_KEY)
      .then((json) => {
        noteDisplaySettings(BOOK_SETTINGS_KEY, true);
        return json;
      })
      .catch(() => {
        noteDisplaySettings(BOOK_SETTINGS_KEY, false);
        return null;
      })
      .then((json) => set({ ...readBookSettings(json, learnValues()), loaded: true }))
      .finally(() => {
        loading = null;
      });
    return loading;
  },

  reload: async () => {
    await loading;
    const json = await readDisplaySettings(BOOK_SETTINGS_KEY);
    noteDisplaySettings(BOOK_SETTINGS_KEY, true);
    set({ ...readBookSettings(json, learnValues()), loaded: true });
  },

  set: (changes) => {
    set(changes);
    writeDisplaySettings(BOOK_SETTINGS_KEY, () => pickBookSettings(get()), changes).catch((e) => console.warn('Saving book settings failed', e));
  },
  toggle: (key) => get().set({ [key]: !get()[key] }),
  changeFontSize: (by) => get().set({ fontSize: clampBookFontSize(get().fontSize + by) }),
  cycleAnnotationGap: () => get().set({ annotationGap: nextAnnotationGap(get().annotationGap) }),
}));
