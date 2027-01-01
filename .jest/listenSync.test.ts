import { listenSongOptions, listeningBlocker, listenToPhoneAudio, listenToSong, phoneAudioBlocker, playCapturedAudio } from '../src/services/listenSync';
import { compareTimings, createWordCollector, HEARING_DELAY_MS, listenWords, timeLines, toLrc, LISTENED_TAG } from '../src/utils/listenSync';
import { matchSyncedLines, parseLrc } from '../src/utils/syncedLyrics';

const lines = [
  '[Verse 1]',
  'Ich laufe durch die leeren Straßen',
  'Der Regen fällt auf mein Gesicht',
  '',
  'Und irgendwo da brennt noch Licht',
  'Bleib nachts wach bis morgen früh',
  'Der Regen fällt auf mein Gesicht',
];

const say = (text: string, startMs: number) => listenWords(text).map((word, i) => ({ word, timeMs: startMs + i * 350 }));

describe('timing lines from what was heard', () => {
  it('times the lines caught, estimates the rest and keeps them in order', () => {
    const heard = [...say('ich laufe durch die leren strasen', 10000), ...say('irgendwo brennt noch licht', 20400), ...say('der regen fällt auf mein gesicht', 30000)];
    const timed = timeLines(lines, heard)!;
    expect(timed.map((t) => t.heard)).toEqual([false, true, false, false, true, false, true]);
    expect(timed[0].timeMs).toBeNull();
    expect(timed[3].timeMs).toBeNull();
    expect(timed[1].timeMs).toBe(10000);
    expect(Math.abs(timed[4].timeMs! - 20050)).toBeLessThan(800);
    // The repeated line takes the later time, not its first place
    expect(timed[6].timeMs).toBe(30000);
    const times = timed.flatMap((t) => (t.timeMs === null ? [] : [t.timeMs]));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('gives nothing when no line fits what was heard', () => {
    expect(timeLines(lines, say('the and a', 1000))).toBeNull();
    expect(timeLines(lines, [])).toBeNull();
  });

  it('keeps estimates inside the song', () => {
    const timed = timeLines(lines, say('ich laufe durch die leeren', 1000), 5000)!;
    expect(Math.max(...timed.map((t) => t.timeMs ?? 0))).toBeLessThanOrEqual(5000);
  });

  it('lines up scripts without spaces by character', () => {
    const timed = timeLines(['君の名前を呼ぶ', '夜が明けるまで'], say('夜が明ける', 8000))!;
    expect(timed[1]).toEqual({ timeMs: 8000, heard: true });
    expect(timed[0].timeMs).toBeLessThan(8000);
  });

  it('turns the timings into synced lyrics Learn can match back', () => {
    const timed = timeLines(lines, say('ich laufe durch die leeren straßen', 61230))!;
    const lrc = `${LISTENED_TAG}\n${toLrc(lines, timed)}`;
    expect(lrc).toContain('[01:01.23] Ich laufe durch die leeren Straßen');
    expect(matchSyncedLines(lines, parseLrc(lrc))).toEqual(timed.map((t) => t.timeMs));
  });

  it('compares with real timings', () => {
    expect(compareTimings([1000, 6000, null, 20000], [0, 5000, 7000, 10000])).toEqual({ lines: 3, medianMs: 1000, leanMs: 1000, close: 2 / 3 });
    expect(compareTimings([null], [1])).toBeNull();
  });

  it('keeps each word at the time it first showed up', () => {
    const words = createWordCollector();
    words.add('ich', false, 5000);
    words.add('ich laufe', false, 6000);
    words.add('ich laufe durch', true, 7000);
    words.add('der', false, 9000);
    words.close();
    expect(words.words()).toEqual([
      { word: 'ich', timeMs: 5000 - HEARING_DELAY_MS },
      { word: 'laufe', timeMs: 6000 - HEARING_DELAY_MS },
      { word: 'durch', timeMs: 7000 - HEARING_DELAY_MS },
      { word: 'der', timeMs: 9000 - HEARING_DELAY_MS },
    ]);
  });
});

describe('listening through a song', () => {
  const fake = () => {
    const handlers: Record<string, (e?: any) => void> = {};
    return {
      handlers,
      start: vi.fn(),
      abort: vi.fn(),
      requestPermissionsAsync: async () => ({ granted: true }),
      addListener: (name: string, handler: (e?: any) => void) => {
        handlers[name] = handler;
        return { remove: () => delete handlers[name] };
      },
    };
  };

  it('starts again when a session ends, and stops on a fatal error', async () => {
    vi.useFakeTimers();
    const module = fake();
    const onFail = vi.fn();
    listenToSong('de', lines, { onResult: vi.fn(), onSessionEnd: vi.fn(), onFail }, { module, os: 'android', version: 34 });
    await vi.advanceTimersByTimeAsync(0);
    expect(module.start).toHaveBeenCalledTimes(1);
    module.handlers.error({ error: 'no-speech' });
    module.handlers.end();
    await vi.advanceTimersByTimeAsync(300);
    expect(module.start).toHaveBeenCalledTimes(2);
    module.handlers.error({ error: 'network' });
    expect(onFail).toHaveBeenCalled();
    expect(module.abort).toHaveBeenCalled();
    expect(module.handlers.end).toBeUndefined();
    vi.useRealTimers();
  });

  it('listens without a break and says where it can’t', () => {
    expect(listenSongOptions('de', lines).continuous).toBe(true);
    expect(listeningBlocker(fake(), 'android', 34)).toBeNull();
    expect(listeningBlocker(fake(), 'android', 32)).toMatch(/Android 13/);
    expect(listeningBlocker(null, 'android', 34)).toMatch(/newest/);
  });
});

describe('listening to the phone’s own sound', () => {
  const fake = (allowed: boolean) => {
    const handlers: Record<string, (e?: any) => void> = {};
    return {
      handlers,
      start: vi.fn(async () => allowed),
      stop: vi.fn(async () => {}),
      addListener: (name: string, handler: (e?: any) => void) => {
        handlers[name] = handler;
        return { remove: () => delete handlers[name] };
      },
    };
  };
  const listener = () => ({ onReady: vi.fn(), onResult: vi.fn(), onSessionEnd: vi.fn(), onLevel: vi.fn(), onFail: vi.fn() });

  it('is ready once allowed, passes on what it hears and stops', async () => {
    const module = fake(true);
    const heard = listener();
    const stop = listenToPhoneAudio('de', lines, heard, { module, os: 'android', version: 34 });
    await vi.waitFor(() => expect(heard.onReady).toHaveBeenCalled());
    module.handlers.onResult({ transcript: 'ich laufe', isFinal: false });
    module.handlers.onLevel({ peak: 0.5 });
    expect(heard.onResult).toHaveBeenCalledWith('ich laufe', false);
    expect(heard.onLevel).toHaveBeenCalledWith(0.5);
    stop();
    expect(module.stop).toHaveBeenCalled();
    expect(module.handlers.onResult).toBeUndefined();
  });

  it('says when the capture was turned down, or can’t work here', async () => {
    const heard = listener();
    listenToPhoneAudio('de', lines, heard, { module: fake(false), os: 'android', version: 34 });
    await vi.waitFor(() => expect(heard.onFail).toHaveBeenCalled());
    expect(heard.onReady).not.toHaveBeenCalled();
    expect(phoneAudioBlocker(null, 'android', 34)).toMatch(/APK/);
    expect(phoneAudioBlocker(fake(true), 'android', 32)).toMatch(/Android 13/);
    expect(phoneAudioBlocker(fake(true), 'ios', 18)).toMatch(/Android/);
  });
});

describe('the listening test on an iPhone', () => {
  it('starts on the microphone and offers no phone audio', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync('src/components/ListenSyncTest.tsx', 'utf8');
    expect(source).toContain("useState(Platform.OS === 'android')");
    expect(source).toMatch(/Platform\.OS === 'android' && \(\s*<View style=\{styles\.choices\}>/);
  });
});

describe('the listening test on the in-app video', () => {
  it('is offered under the YouTube video', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/screens/LearnScreen.tsx', 'utf8')).toContain('<YouTubeVideo song={song} note={videoNote} onListenTest={openListenTest} />');
    expect(readFileSync('src/components/YouTubeVideo.tsx', 'utf8')).toContain('Sync by listening (test)');
  });
});

describe('playing back what was captured', () => {
  it('says when it ends, when there is nothing, and when the app can’t', async () => {
    const handlers: Record<string, () => void> = {};
    const module = {
      playRecording: vi.fn(async () => true),
      stopPlaying: vi.fn(async () => {}),
      addListener: (name: string, handler: () => void) => {
        handlers[name] = handler;
        return { remove: () => delete handlers[name] };
      },
    };
    const done = vi.fn();
    playCapturedAudio(done, { module, os: 'android', version: 34 });
    handlers.onPlayed();
    expect(done).toHaveBeenCalledWith(true);
    module.playRecording.mockResolvedValueOnce(false);
    const none = vi.fn();
    playCapturedAudio(none, { module, os: 'android', version: 34 });
    await vi.waitFor(() => expect(none).toHaveBeenCalledWith(false));
    expect(playCapturedAudio(done, { module: {}, os: 'android', version: 34 })).toBeNull();
  });

  it('never restarts a song that is already on', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync('src/components/ListenSyncTest.tsx', 'utf8');
    expect(source).toContain('if (!now || !isThisSong(now)) return void sync.playSong();');
    expect(source.match(/sync\.playSong\(\)/g)).toHaveLength(1);
  });
});
