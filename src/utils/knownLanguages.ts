import { watchPersistedState } from '../hooks/usePersistedState';
import { setAutomaticIgnoreEnv } from './automaticIgnores';
import { isLearnFrom, learnFromFor, LEARN_FROM_KEY, NO_LEARN_FROM, type LearnFrom } from './learnFrom';
import { LEARNING_LANGUAGES_KEY } from './learningLanguages';
import { isNativeLanguage, isNativeLanguageList, NATIVE_LANGUAGES_KEY } from './nativeLanguages';

let watching: Promise<void> | undefined;
/**
 * Keeps which languages' words are ignored in other languages' lyrics (automaticIgnores.ts, LYR-641) in step with
 * Settings and cloud sync: the native languages, and the one a language is translated into (English unless another
 * is picked). App waits for it, so words aren't counted before; `onChange` hears of each change.
 */
export const watchKnownLanguages = (onChange: () => void): Promise<void> => (watching ??= (async () => {
  let native: string[] = [];
  let learning: string[] = [];
  let learnFrom: LearnFrom = NO_LEARN_FROM;
  let ready = false;
  const update = () => {
    if (!ready) return;
    setAutomaticIgnoreEnv({
      languagesFor: (language) => [...new Set([...native, learnFromFor(language, learnFrom)])],
      // Never asked (a profile from before the setup): any language but a native one may be
      isLearning: (language) => isNativeLanguage(language, learning) || (!learning.length && !isNativeLanguage(language, native)),
    });
    onChange();
  };
  await Promise.all([
    watchPersistedState(NATIVE_LANGUAGES_KEY, isNativeLanguageList, (value) => { native = value; update(); }),
    watchPersistedState(LEARNING_LANGUAGES_KEY, isNativeLanguageList, (value) => { learning = value; update(); }),
    watchPersistedState(LEARN_FROM_KEY, isLearnFrom, (value) => { learnFrom = value; update(); }),
  ]);
  ready = true;
  update();
})());
