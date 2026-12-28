import { LANGUAGES } from '../constants/languages';
import { markTouched } from '../utils/inUse';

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

// iPhones only listen in one of these exact locales, so a bare "en" is refused as an unsupported language, though
// Android and browsers take it (LYR-511). One per language, in the region the iPhone's own voice is asked for
// (services/textToSpeech.ts). A language that isn't here can't be recognized by an iPhone at all.
const IPHONE_LOCALES = new Map(
  (
    'ar-SA ca-ES cs-CZ da-DK de-DE el-GR en-US es-ES fi-FI fr-FR he-IL hi-IN hr-HR hu-HU id-ID it-IT ja-JP ko-KR ' +
    'ms-MY nl-NL pl-PL pt-PT ro-RO ru-RU sk-SK sv-SE th-TH tr-TR uk-UA vi-VN zh-CN'
  )
    .split(' ')
    .map((locale) => [locale.split('-')[0], locale] as const),
);
IPHONE_LOCALES.set('no', 'nb-NO').set('yue', 'zh-HK');

/** The recognizer's locale for a saved word's language, given as a name or a code */
export function speechLocale(language: string, os: string = platformOS()): string {
  const lower = language.toLowerCase();
  const found =
    LANGUAGES.find((l) => l.code === lower || l.name.toLowerCase() === lower) ??
    LANGUAGES.find((l) => l.code === lower.split(/[-_]/)[0]);
  const code = found?.code ?? lower;
  if (os === 'ios') return IPHONE_LOCALES.get(code) ?? code;
  return code === 'zh' ? 'zh-CN' : code === 'yue' ? 'yue-HK' : code;
}

export type ListenOutcome =
  | {
      type: 'heard';
      alternatives: string[];
    }
  | {
      type: 'nothing';
    }
  | {
      type: 'denied';
    }
  | {
      type: 'unavailable';
    };

/**
 * What to check against the word: the final guesses, then the newest partial guess. A recognizer often
 * has a partial guess for one short word but ends with no final one ("no match").
 */
export function heardGuesses(final: string[], partial: string[]): string[] {
  return [
    ...new Set(
      [
        ...final,
        ...partial,
      ]
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
}

/** How listening ends on a recognizer error, given what it had heard so far */
export function outcomeOnError(error: string | undefined, heard: string[]): ListenOutcome {
  if (error === 'not-allowed')
    return {
      type: 'denied',
    };
  // Stopped by hand: nothing to check
  if (error === 'aborted')
    return {
      type: 'nothing',
    };
  // Android ends one short word with "no match" (reported as no-speech) even when it had a partial guess
  if (heard.length)
    return {
      type: 'heard',
      alternatives: heard,
    };
  // 'network': a Chromium browser that can't reach Google's speech servers (e.g. Brave) never will
  if (
    [
      'language-not-supported',
      'service-not-allowed',
      'network',
    ].includes(error ?? '')
  )
    return {
      type: 'unavailable',
    };
  return {
    type: 'nothing',
  };
}

/** How to listen: for one word (the default), or for a whole lyric line said in one go (LYR-211) */
export interface ListenHow {
  /** A whole line: the free-form model, which keeps listening through a sentence */
  line?: boolean;
  /**
   * What's been heard so far, as it comes in: the best guess, then every guess. Returning true means
   * that's all there was to hear (the word, or the whole line, is said), so listening ends right there
   * instead of waiting for the recognizer to notice the silence.
   */
  onPartial?: (text: string, alternatives: string[]) => boolean | void;
}

/** The recognizer's options for hearing one word (or a short phrase), or a whole line */
export function listenOptions(language: string, word: string, how: ListenHow = {}, os: string = platformOS()) {
  if (how.line) {
    return {
      lang: speechLocale(language, os),
      interimResults: true,
      maxAlternatives: 5,
      contextualStrings: [word],
      continuous: false,
      // A sung line is a sentence: the dictation models wait for it to end, the web-search one cuts it short
      androidIntentOptions: {
        EXTRA_LANGUAGE_MODEL: 'free_form',
      },
      iosTaskHint: 'dictation',
    };
  }
  return {
    lang: speechLocale(language, os),
    // Partial guesses too, since a short word may get no final one
    interimResults: true,
    maxAlternatives: 10,
    contextualStrings: [
      word,
    ],
    continuous: false,
    // Android's free-form (dictation) model often gives up on one short word; the web-search one is built for short queries
    androidIntentOptions: {
      EXTRA_LANGUAGE_MODEL: 'web_search',
    },
    // iPhone: expect a short answer, not dictated sentences
    iosTaskHint: 'search',
  };
}

/**
 * Listens once for the word to be said and calls back with what was heard, or why it wasn't. onReady
 * is called once the recognizer is really hearing, since a word said before that is cut off. Returns a
 * function that stops listening.
 */
export function listenForWord(
  language: string,
  word: string,
  onDone: (outcome: ListenOutcome) => void,
  onReady?: () => void,
  how?: ListenHow,
): () => void {
  if (!hasSpeechModule()) {
    onDone({
      type: 'unavailable',
    });
    return () => {};
  }
  return listenWith(Module, language, word, onDone, onReady, how);
}

/** listenForWord with a given speech module */
export function listenWith(
  module: any,
  language: string,
  word: string,
  onDone: (outcome: ListenOutcome) => void,
  onReady?: () => void,
  how: ListenHow = {},
): () => void {
  let finished = false;
  let final: string[] = [];
  let partial: string[] = [];
  const heard = () => heardGuesses(final, partial);
  const subs: {
    remove: () => void;
  }[] = [];
  const finish = (outcome: ListenOutcome) => {
    if (finished) return;
    finished = true;
    subs.forEach((s) => s.remove());
    onDone(outcome);
  };
  void (async () => {
    try {
      if (!module.isRecognitionAvailable?.())
        return finish({
          type: 'unavailable',
        });
      const permission = await module.requestPermissionsAsync();
      if (!permission.granted)
        return finish({
          type: 'denied',
        });
      if (finished) return;
      subs.push(
        module.addListener('start', () => {
          if (!finished) onReady?.();
        }),
        module.addListener('result', (event: any) => {
          const alternatives: string[] = (event?.results ?? []).map((r: any) => r?.transcript).filter(Boolean);
          if (!alternatives.length) return;
          // Speaking is using the app, as a tap is
          markTouched();
          if (event?.isFinal === false) partial = alternatives;
          else final = alternatives;
          if (finished || how.onPartial?.(alternatives[0], alternatives) !== true) return;
          // Finished first, so what aborting reports ("aborted") isn't taken for the answer
          finish({
            type: 'heard',
            alternatives: heard(),
          });
          try {
            module.abort?.();
          } catch {
            // Already stopped
          }
        }),
        module.addListener('error', (event: any) => finish(outcomeOnError(event?.error, heard()))),
        module.addListener('end', () => {
          const guesses = heard();
          finish(
            guesses.length
              ? {
                  type: 'heard',
                  alternatives: guesses,
                }
              : {
                  type: 'nothing',
                },
          );
        }),
      );
      module.start(listenOptions(language, word, how));
    } catch {
      finish({
        type: 'unavailable',
      });
    }
  })();
  return () => {
    if (finished) return;
    try {
      module?.abort?.();
    } catch {
      // Already stopped
    }
    finish({
      type: 'nothing',
    });
  };
}
