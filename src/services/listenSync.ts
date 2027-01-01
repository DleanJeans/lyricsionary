/** Keeps speech recognition going for a whole song (LYR-663) */

declare const require: (id: string) => any;

function load(): { module: any; os: string; version: number } {
  try {
    const { Platform } = require('react-native');
    return {
      module: require('expo-speech-recognition').ExpoSpeechRecognitionModule ?? null,
      os: Platform.OS,
      version: Number(Platform.Version),
    };
  } catch {
    // An old APK without the module
    return { module: null, os: 'android', version: 0 };
  }
}

/** Why a song can't be listened to here, or null when it can */
export function listeningBlocker(module: any, os: string, version: number): string | null {
  if (os === 'web') return 'Listening only works in the phone app.';
  if (!module || typeof module.start !== 'function') return "This version of the app can't listen. Install the newest one.";
  if (os === 'android' && version < 33) return 'Listening to a whole song needs Android 13 or newer.';
  return null;
}

const FATAL: Record<string, string> = {
  'not-allowed': 'The microphone isn’t allowed. Allow it in the phone’s settings.',
  'service-not-allowed': 'Speech recognition isn’t allowed on this phone.',
  'language-not-supported': 'This phone can’t recognize the song’s language.',
  network: 'Speech recognition needs a connection.',
};

export function listenSongOptions(language: string, lyrics: string[]) {
  return {
    lang: language,
    interimResults: true,
    // Android 13+: the app records and hands the sound over, with no beeps and no end at the first pause
    continuous: true,
    maxAlternatives: 1,
    // The words to expect
    contextualStrings: [...new Set(lyrics.map((line) => line.trim()).filter(Boolean))].slice(0, 100),
    androidIntentOptions: { EXTRA_LANGUAGE_MODEL: 'free_form' },
    iosTaskHint: 'dictation',
    // iPhone: leave the music playing
    iosCategory: { category: 'playAndRecord', categoryOptions: ['mixWithOthers', 'defaultToSpeaker', 'allowBluetoothA2DP'], mode: 'default' },
  };
}

export interface SongListener {
  /** Listening has begun: the song can be started */
  onReady?: () => void;
  /** Phone audio only: how loud the last second of captured sound was, 0 to 1 */
  onLevel?: (peak: number) => void;
  onResult: (transcript: string, isFinal: boolean) => void;
  /** One recognition session ended; another starts unless stopped */
  onSessionEnd: () => void;
  onFail: (message: string) => void;
}

/** Listens until the returned function is called, starting again whenever the recognizer gives up */
export function listenToSong(language: string, lyrics: string[], listener: SongListener, loaded = load()): () => void {
  const { module, os, version } = loaded;
  const blocker = listeningBlocker(module, os, version);
  if (blocker) {
    listener.onFail(blocker);
    return () => {};
  }
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const subs: { remove: () => void }[] = [];
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timer) clearTimeout(timer);
    subs.forEach((s) => s.remove());
    try {
      module.abort?.();
    } catch {
      // Already stopped
    }
  };
  const fail = (message: string) => {
    stop();
    listener.onFail(message);
  };
  let ready = false;
  const start = () => {
    try {
      module.start(listenSongOptions(language, lyrics));
      if (!ready) {
        ready = true;
        listener.onReady?.();
      }
    } catch {
      fail('Speech recognition couldn’t start.');
    }
  };
  void (async () => {
    try {
      const permission = await module.requestPermissionsAsync();
      if (stopped) return;
      if (!permission.granted) return fail(FATAL['not-allowed']);
      subs.push(
        module.addListener('result', (event: any) => {
          const transcript = event?.results?.[0]?.transcript;
          if (transcript) listener.onResult(transcript, event.isFinal !== false);
        }),
        module.addListener('error', (event: any) => {
          const message = FATAL[event?.error];
          if (message) fail(message);
        }),
        module.addListener('end', () => {
          listener.onSessionEnd();
          // Singing it couldn't make out ends the session: carry on
          if (!stopped) timer = setTimeout(start, 200);
        }),
      );
      start();
    } catch {
      fail('Speech recognition couldn’t start.');
    }
  })();
  return stop;
}

export function listeningBlockerHere(): string | null {
  const { module, os, version } = load();
  return listeningBlocker(module, os, version);
}

/** The app's own module that captures what the phone plays (modules/phone-audio); null in an older APK */
function loadPhoneAudio(): { module: any; os: string; version: number } {
  try {
    const { Platform } = require('react-native');
    return {
      module: Platform.OS === 'android' ? require('expo').requireOptionalNativeModule('PhoneAudio') : null,
      os: Platform.OS,
      version: Number(Platform.Version),
    };
  } catch {
    return { module: null, os: 'android', version: 0 };
  }
}

/** Why the phone's own sound can't be listened to here, or null when it can */
export function phoneAudioBlocker(module: any, os: string, version: number): string | null {
  if (os !== 'android') return 'Phone audio only works on Android.';
  if (version < 33) return 'Phone audio needs Android 13 or newer.';
  if (!module) return 'Phone audio needs the newest version of the app. Install the latest APK.';
  return null;
}

export const phoneAudioBlockerHere = (): string | null => {
  const { module, os, version } = loadPhoneAudio();
  return phoneAudioBlocker(module, os, version);
};

/**
 * Plays what Phone audio last captured, to hear whether anything came through. Returns how to stop it,
 * or null in an APK that doesn't keep the recording.
 */
export function playCapturedAudio(onDone: (played: boolean) => void, loaded = loadPhoneAudio()): (() => void) | null {
  const { module } = loaded;
  if (typeof module?.playRecording !== 'function') return null;
  let over = false;
  const sub = module.addListener('onPlayed', () => finish(true));
  const finish = (played: boolean) => {
    if (over) return;
    over = true;
    sub.remove();
    onDone(played);
  };
  void Promise.resolve(module.playRecording())
    .then((started) => !started && finish(false))
    .catch(() => finish(false));
  return () => {
    void Promise.resolve(module.stopPlaying()).catch(() => {});
    finish(true);
  };
}

export const canPlayCapturedAudio = () => typeof loadPhoneAudio().module?.playRecording === 'function';

/** listenToSong, hearing the phone's own sound instead of the microphone, so earbuds are fine */
export function listenToPhoneAudio(language: string, lyrics: string[], listener: SongListener, loaded = loadPhoneAudio()): () => void {
  const { module, os, version } = loaded;
  const blocker = phoneAudioBlocker(module, os, version);
  if (blocker) {
    listener.onFail(blocker);
    return () => {};
  }
  let stopped = false;
  const subs: { remove: () => void }[] = [
    module.addListener('onResult', (event: any) => listener.onResult(event.transcript, !!event.isFinal)),
    module.addListener('onSessionEnd', () => listener.onSessionEnd()),
    module.addListener('onLevel', (event: any) => listener.onLevel?.(event.peak)),
    module.addListener('onFail', (event: any) => fail(event.message)),
  ];
  const stop = () => {
    if (stopped) return;
    stopped = true;
    subs.forEach((s) => s.remove());
    void Promise.resolve(module.stop()).catch(() => {});
  };
  const fail = (message: string) => {
    stop();
    listener.onFail(message);
  };
  void (async () => {
    try {
      // The microphone permission, which capturing any sound needs
      const permission = await require('expo-speech-recognition').ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (stopped) return;
      if (!permission.granted) return fail(FATAL['not-allowed']);
    } catch {
      // Asked elsewhere, or not here (tests)
    }
    try {
      const started = await module.start(language, listenSongOptions(language, lyrics).contextualStrings);
      if (stopped) return;
      if (!started) return fail('Screen capture wasn’t allowed, so the phone’s sound can’t be heard.');
      listener.onReady?.();
    } catch (e: any) {
      fail(e?.message ?? 'Capture couldn’t start.');
    }
  })();
  return stop;
}
