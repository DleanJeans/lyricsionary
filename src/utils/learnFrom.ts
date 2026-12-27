import { usePersistedState, watchPersistedState } from '../hooks/usePersistedState';
import { getLanguageNameFromCode, isSameLanguage } from '../constants/languages';

/**
 * The language each learning language is translated into (LYR-499, Settings > Learning): one default, and the
 * languages learned from another one, e.g. English from Vietnamese while the rest are learned from English.
 */
export const LEARN_FROM_KEY = '@lyricsionary_learn_from';
export const DEFAULT_LEARN_FROM = 'English';

export interface LearnFrom {
  /** Unset until one is picked, so nothing changes before */
  default?: string;
  /** `from` is empty on a row added but not picked yet (LYR-540): that language stays on the default */
  except: { language: string; from: string }[];
}

export const NO_LEARN_FROM: LearnFrom = { except: [] };

export const isLearnFrom = (value: unknown): value is LearnFrom => {
  if (!value || typeof value !== 'object') return false;
  const v = value as LearnFrom;
  return (
    (v.default === undefined || typeof v.default === 'string') &&
    Array.isArray(v.except) &&
    v.except.every((e) => !!e && typeof e.language === 'string' && typeof e.from === 'string')
  );
};

/** The language picked in Settings for `language`; undefined when none was, or it's the language itself */
export function pickedLearnFrom(language: string | undefined, setting: LearnFrom): string | undefined {
  if (!language) return undefined;
  const from = setting.except.find((e) => isSameLanguage(e.language, language))?.from || setting.default;
  return from && !isSameLanguage(from, language) ? from : undefined;
}

/** The language `language` is translated into: the one picked, else English */
export const learnFromFor = (language: string | undefined, setting: LearnFrom): string =>
  pickedLearnFrom(language, setting) ?? DEFAULT_LEARN_FROM;

/** The languages Write starts on for a song: its own, from the one picked in Settings for it; undefined when none was */
export function writeStartPair(songLanguage: string | undefined, setting: LearnFrom): { from: string; to: string } | undefined {
  const from = pickedLearnFrom(songLanguage, setting);
  return from && songLanguage ? { from, to: getLanguageNameFromCode(songLanguage) ?? songLanguage } : undefined;
}

/** The setting with `language` learned from `from`, in its place in the list or at its end */
export function withException(setting: LearnFrom, language: string, from: string): LearnFrom {
  const known = setting.except.some((e) => isSameLanguage(e.language, language));
  return {
    ...setting,
    except: known
      ? setting.except.map((e) => (isSameLanguage(e.language, language) ? { ...e, from } : e))
      : [...setting.except, { language, from }],
  };
}

/** The setting with `language` back on the default */
export const withoutException = (setting: LearnFrom, language: string): LearnFrom => ({
  ...setting,
  except: setting.except.filter((e) => !isSameLanguage(e.language, language)),
});

/** The items in the language `language` is learned from first, the rest in their order; the same list when none was picked */
export function learnFromFirst<T extends { language?: string }>(items: T[], language: string | undefined, setting: LearnFrom): T[] {
  const from = pickedLearnFrom(language, setting);
  if (!from) return items;
  const first = items.filter((i) => !!i.language && isSameLanguage(i.language, from));
  return first.length ? [...first, ...items.filter((i) => !first.includes(i))] : items;
}

export const useLearnFrom = () => usePersistedState<LearnFrom>(LEARN_FROM_KEY, NO_LEARN_FROM, isLearnFrom);

// The setting as it is now, for code outside of components (quiz lines, book versions, Wiktionary meanings)
let current: LearnFrom = NO_LEARN_FROM;
export const currentLearnFrom = (): LearnFrom => current;
export const setCurrentLearnFrom = (setting: LearnFrom): void => {
  current = setting;
};

let watching: Promise<void> | undefined;
/** Reads the setting and keeps currentLearnFrom in step with Settings and cloud sync; App waits for it before it draws */
export const watchLearnFrom = (): Promise<void> => (watching ??= watchPersistedState(LEARN_FROM_KEY, isLearnFrom, setCurrentLearnFrom));
