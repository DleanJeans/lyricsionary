import { requireOptionalNativeModule } from 'expo';
import { canSpeakWith, voiceFor } from '../utils/speechFallback';
import { warnIfQuiet } from '../utils/volumeWarning';

// Android: the phone's own text-to-speech through expo-speech. Loaded lazily, so an app updated over the
// air onto an APK built before expo-speech was added just has no voice button instead of crashing
type SpeechModule = typeof import('expo-speech');
type Voice = Awaited<ReturnType<SpeechModule['getAvailableVoicesAsync']>>[number];

let speech: SpeechModule | null | undefined;
function speechModule(): SpeechModule | null {
  if (speech === undefined) {
    try {
      speech = requireOptionalNativeModule('ExpoSpeech') ? (require('expo-speech') as SpeechModule) : null;
    } catch {
      speech = null;
    }
  }
  return speech;
}

let voicesPromise: Promise<Voice[]> | null = null;
function voices(module: SpeechModule): Promise<Voice[]> {
  voicesPromise ??= module.getAvailableVoicesAsync().then(
    (list) => {
      // The engine can answer with none while it's still starting: ask again next time
      if (list.length === 0) voicesPromise = null;
      return list;
    },
    () => {
      voicesPromise = null;
      return [];
    },
  );
  return voicesPromise;
}

/** False on an APK built before expo-speech was added */
export const hasTextToSpeech = () => !!speechModule();

export async function listVoices(): Promise<Voice[]> {
  const module = speechModule();
  return module ? voices(module) : [];
}

/** Whether the phone has a voice for this language (a BCP 47 tag, e.g. de or zh-CN) */
export async function canSpeak(lang: string): Promise<boolean> {
  const module = speechModule();
  if (!module) return false;
  return canSpeakWith(await voices(module), lang);
}

let stopCurrent: (() => void) | null = null;

/** Says the text and calls onDone when it ends or fails. Returns a function that stops it without calling onDone. */
export function speak(text: string, lang: string, onDone: () => void): () => void {
  const module = speechModule();
  if (!module) {
    onDone();
    return () => {};
  }
  // The one speaking before is cut off, and its button told it ended
  stopCurrent?.();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    if (stopCurrent === stop) stopCurrent = null;
    onDone();
  };
  const stop = () => {
    finish();
    void module.stop();
  };
  stopCurrent = stop;
  void warnIfQuiet();
  void voices(module).then((list) => {
    if (done) return;
    const voice = voiceFor(list, lang);
    module.speak(text, { language: voice?.language ?? lang, onDone: finish, onStopped: finish, onError: finish });
  });
  return () => {
    done = true;
    if (stopCurrent === stop) {
      stopCurrent = null;
      void module.stop();
    }
  };
}
