import { create } from 'zustand';
import { deleteBookFontFiles, loadBookFontFiles, loadBookFontSample } from '../services/bookFontFiles';
import { findBookFont, sampleName } from '../utils/books/bookFonts';
import { useBookSettings } from './useBookSettings';

/** The added book fonts that are ready to draw with, and the one being tried on the page (LYR-482). Not saved */
interface BookFontsState {
  ready: Record<string, boolean>;
  /** Files being downloaded: how many of how many */
  progress: Record<string, { done: number; total: number } | undefined>;
  failed: Record<string, boolean>;
  /** By family and sample text (sampleName) */
  samples: Record<string, 'loading' | 'ready' | 'failed' | undefined>;
  /** The font tried on the page before it's added */
  preview: string | null;
  setPreview: (family: string | null) => void;
  /** Gets the font's files, from the device or Google, and registers them; false when that fails */
  ensure: (family: string) => Promise<boolean>;
  sample: (family: string, text: string) => void;
  discard: (family: string) => void;
  /** Shows a font on the page without adding it; the same one again stops */
  tryOut: (family: string) => void;
  /** Downloads a font, adds it to the list and reads in it */
  add: (family: string) => Promise<void>;
  cancel: (family: string) => void;
  remove: (family: string) => void;
  /** The list of fonts was left: the page goes back to the chosen font and files that weren't kept are deleted */
  done: () => void;
}

const pending = new Map<string, Promise<boolean>>();
/** Fonts that may have files here without being in the list: tried, removed or cancelled */
const touched = new Set<string>();
const cancelled = new Set<string>();

export const useBookFonts = create<BookFontsState>((set, get) => ({
  ready: {},
  progress: {},
  failed: {},
  samples: {},
  preview: null,
  setPreview: (preview) => set({ preview }),

  ensure: (family) => {
    const font = findBookFont(family);
    if (!font) return Promise.resolve(false);
    if (get().ready[family]) return Promise.resolve(true);
    let loading = pending.get(family);
    if (!loading) {
      set((s) => ({ failed: { ...s.failed, [family]: false } }));
      loading = loadBookFontFiles(font, (done, total) => set((s) => ({ progress: { ...s.progress, [family]: { done, total } } })))
        .then(() => {
          set((s) => ({ ready: { ...s.ready, [family]: true } }));
          return true;
        })
        .catch((e) => {
          console.warn(`Loading the font ${family} failed`, e);
          set((s) => ({ failed: { ...s.failed, [family]: true } }));
          return false;
        })
        .finally(() => {
          pending.delete(family);
          set((s) => ({ progress: { ...s.progress, [family]: undefined } }));
        });
      pending.set(family, loading);
    }
    return loading;
  },

  sample: (family, text) => {
    const font = findBookFont(family);
    const key = sampleName(family, text);
    const now = get().samples[key];
    if (!font || now === 'loading' || now === 'ready') return;
    const note = (state: 'loading' | 'ready' | 'failed') => set((s) => ({ samples: { ...s.samples, [key]: state } }));
    note('loading');
    loadBookFontSample(font, text).then(
      () => note('ready'),
      () => note('failed'),
    );
  },

  discard: (family) => {
    const font = findBookFont(family);
    if (!font) return;
    // Wait for a download under way, so it doesn't write the files back
    void (pending.get(family) ?? Promise.resolve())
      .then(() => deleteBookFontFiles(font))
      .then(() => set((s) => ({ ready: { ...s.ready, [family]: false } })))
      .catch((e) => console.warn('Removing the font failed', e));
  },

  tryOut: (family) => {
    if (get().preview === family) return set({ preview: null });
    touched.add(family);
    cancelled.delete(family);
    set({ preview: family });
    void get().ensure(family);
  },

  add: async (family) => {
    cancelled.delete(family);
    touched.add(family);
    if (!(await get().ensure(family)) || cancelled.has(family)) return;
    const { fonts, set: save } = useBookSettings.getState();
    save({ fonts: fonts.includes(family) ? fonts : [...fonts, family], font: family });
    set({ preview: null });
  },

  cancel: (family) => {
    cancelled.add(family);
    if (get().preview === family) set({ preview: null });
  },

  remove: (family) => {
    const { fonts, font, set: save } = useBookSettings.getState();
    touched.add(family);
    save({ fonts: fonts.filter((f) => f !== family), ...(font === family ? { font: '' } : {}) });
  },

  done: () => {
    set({ preview: null });
    const { fonts, font } = useBookSettings.getState();
    for (const family of touched) if (family !== font && !fonts.includes(family)) get().discard(family);
    touched.clear();
  },
}));
