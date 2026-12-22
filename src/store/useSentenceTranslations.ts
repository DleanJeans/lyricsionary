import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist } from '../services/storageWrites';
import { lineNoteKey } from '../utils/lineNotes';

/**
 * Translations the context card's DeepL button made (LYR-224), kept by sentence so every word or phrase
 * saved from the same sentence shows the same translation, until it is deleted.
 */
export const SENTENCE_TRANSLATIONS_KEY = '@lyricsionary_deepl_sentences';

export type SentenceTranslations = Record<string, string>;

export const getSentenceTranslation = (sentences: SentenceTranslations, line: string): string | undefined => {
  const key = lineNoteKey(line);
  return key ? sentences[key] : undefined;
};

/** The translations with this sentence's set, or removed when the text is empty */
export function withSentenceTranslation(sentences: SentenceTranslations, line: string, text: string): SentenceTranslations {
  const key = lineNoteKey(line);
  if (!key) return sentences;
  const next = { ...sentences };
  if (text.trim()) next[key] = text.trim();
  else delete next[key];
  return next;
}

export const readSentenceTranslations = (json: string | null): SentenceTranslations => {
  try {
    const parsed = json ? JSON.parse(json) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === 'string' && v)) as SentenceTranslations;
  } catch {
    return {};
  }
};

interface State {
  sentences: SentenceTranslations;
  loaded: boolean;
  load: () => Promise<void>;
  set: (line: string, text: string) => void;
}

let loading: Promise<void> | null = null;

export const useSentenceTranslations = create<State>((set, get) => ({
  sentences: {},
  loaded: false,
  load: () => {
    if (get().loaded) return Promise.resolve();
    loading ??= AsyncStorage.getItem(SENTENCE_TRANSLATIONS_KEY)
      .catch(() => null)
      // Anything set before the read finished stays
      .then((json) => set((s) => ({ sentences: { ...readSentenceTranslations(json), ...s.sentences }, loaded: true })))
      .finally(() => {
        loading = null;
      });
    return loading;
  },
  set: (line, text) => {
    set((s) => ({ sentences: withSentenceTranslation(s.sentences, line, text) }));
    persist(SENTENCE_TRANSLATIONS_KEY, () => JSON.stringify(get().sentences)).catch((e) => console.warn('Saving translations failed', e));
  },
}));
