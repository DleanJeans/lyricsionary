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
  const start = () => {
    try {
      module.start(listenSongOptions(language, lyrics));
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
