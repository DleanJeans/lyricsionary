import { LANGUAGES } from '../constants/languages';

// The native module only exists in an APK built with expo-speech-recognition, so an app updated over
// the air onto an older APK has to cope without it
declare const require: (id: string) => any;
let Module: any = null;
try {
  Module = require('expo-speech-recognition').ExpoSpeechRecognitionModule ?? null;
} catch {
  Module = null;
}

// Read lazily, so unit tests (which can't load react-native) can still import this file
const platformOS = (): string => {
  try {
    return require('react-native').Platform.OS;
  } catch {
    return 'android';
  }
};

/**
 * Whether this build has speech recognition at all (an old APK doesn't). On web the library is always
 * there, but only some browsers have the Web Speech API (Chrome, Edge, Safari; not Firefox or forks
 * such as Brave), so voice quizzes are asked only where the browser has it.
 */
export const hasSpeechModule = () => canRecognizeWith(Module, platformOS());

/** hasSpeechModule for a given speech module and platform */
export function canRecognizeWith(module: any, os: string): boolean {
  if (!module || typeof module.start !== 'function') return false;
  if (os !== 'web') return true;
  try {
    return !!module.isRecognitionAvailable?.();
  } catch {
    return false;
  }
}

/**
 * How a word can be said here: the recognizer listens; in a browser without one, the computer's own
 * Dictation types it into a box (utils/osDictation.ts); on a phone without one, it can't be said at all.
 */
export type SpeechMode = 'recognizer' | 'dictation' | 'none';
export function speechModeFor(module: any, os: string): SpeechMode {
  if (canRecognizeWith(module, os)) return 'recognizer';
  return os === 'web' ? 'dictation' : 'none';
}
export const speechMode = (): SpeechMode => speechModeFor(Module, platformOS());
/** After the recognizer turned out not to work: a browser falls back to Dictation */
export const speechFallbackMode = (): SpeechMode => (platformOS() === 'web' ? 'dictation' : 'none');
/** Whether voice quizzes can be asked at all */
export const canAskSpeaking = () => speechMode() !== 'none';

/** The words for what can't recognize speech: the browser's device on web, the phone in the app */
export const speechDeviceWord = () => (platformOS() === 'web' ? 'device' : 'phone');

/** The recognizer's locale for a saved word's language, given as a name or a code */
export function speechLocale(language: string): string {
  const lower = language.toLowerCase();
  const found = LANGUAGES.find((l) => l.code === lower || l.name.toLowerCase() === lower) ?? LANGUAGES.find((l) => l.code === lower.split(/[-_]/)[0]);
  const code = found?.code ?? lower;
  return code === 'zh' ? 'zh-CN' : code === 'yue' ? 'yue-HK' : code;
}

export type ListenOutcome =
  | { type: 'heard'; alternatives: string[] }
  | { type: 'nothing' }
  | { type: 'denied' }
  | { type: 'unavailable' };

/**
 * Listens once for the word to be said and calls back with what was heard, or why it wasn't. Returns
 * a function that stops listening.
 */
export function listenForWord(language: string, word: string, onDone: (outcome: ListenOutcome) => void): () => void {
  if (!hasSpeechModule()) {
    onDone({ type: 'unavailable' });
    return () => {};
  }
  let finished = false;
  let heard: string[] = [];
  const subs: { remove: () => void }[] = [];
  const finish = (outcome: ListenOutcome) => {
    if (finished) return;
    finished = true;
    subs.forEach((s) => s.remove());
    onDone(outcome);
  };
  void (async () => {
    try {
      if (!Module.isRecognitionAvailable?.()) return finish({ type: 'unavailable' });
      const permission = await Module.requestPermissionsAsync();
      if (!permission.granted) return finish({ type: 'denied' });
      subs.push(
        Module.addListener('result', (event: any) => {
          const alternatives: string[] = (event?.results ?? []).map((r: any) => r?.transcript).filter(Boolean);
          if (alternatives.length) heard = alternatives;
        }),
        Module.addListener('error', (event: any) => {
          if (event?.error === 'not-allowed') finish({ type: 'denied' });
          else if (event?.error === 'no-speech' || event?.error === 'speech-timeout' || event?.error === 'aborted') finish({ type: 'nothing' });
          else if (heard.length) finish({ type: 'heard', alternatives: heard });
          // 'network': a Chromium browser that can't reach Google's speech servers (e.g. Brave) never will
          else finish({ type: ['language-not-supported', 'service-not-allowed', 'network'].includes(event?.error) ? 'unavailable' : 'nothing' });
        }),
        Module.addListener('end', () => finish(heard.length ? { type: 'heard', alternatives: heard } : { type: 'nothing' }))
      );
      Module.start({ lang: speechLocale(language), interimResults: false, maxAlternatives: 10, contextualStrings: [word], continuous: false });
    } catch {
      finish({ type: 'unavailable' });
    }
  })();
  return () => {
    if (finished) return;
    try {
      Module?.abort?.();
    } catch {
      // Already stopped
    }
    finish({ type: 'nothing' });
  };
}
