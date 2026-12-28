import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  heardGuesses,
  type ListenOutcome,
  listenOptions,
  listenWith,
  outcomeOnError,
  speechLocale,
} from '../src/services/speechRecognition';
import { LANGUAGES } from '../src/constants/languages';
import { checkSpokenAnswer } from '../src/utils/wordQuiz';

/** A stand-in speech module whose events the test fires by hand */
function fakeModule() {
  const listeners: Record<string, ((event?: any) => void)[]> = {};
  const module = {
    isRecognitionAvailable: () => true,
    requestPermissionsAsync: async () => ({
      granted: true,
    }),
    addListener: (name: string, fn: (event?: any) => void) => {
      (listeners[name] ??= []).push(fn);
      return {
        remove: () => (listeners[name] = listeners[name].filter((f) => f !== fn)),
      };
    },
    start: vi.fn(),
    abort: vi.fn(),
    fire: (name: string, event?: any) => (listeners[name] ?? []).forEach((fn) => fn(event)),
  };
  return module;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('LYR-143: hearing a single word in the speaking quiz', () => {
  it('asks for partial guesses and a short-query model', () => {
    const options = listenOptions('German', 'Hund');
    expect(options.interimResults).toBe(true);
    expect(options.androidIntentOptions).toEqual({
      EXTRA_LANGUAGE_MODEL: 'web_search',
    });
    expect(options.iosTaskHint).toBe('search');
    expect(options.contextualStrings).toEqual([
      'Hund',
    ]);
    expect(options.lang).toBe('de');
  });

  it('keeps final guesses first, then the partial one, without repeats', () => {
    expect(
      heardGuesses(
        [
          'Hund',
          'und',
        ],
        [
          'Hund ',
          'hunt',
        ],
      ),
    ).toEqual([
      'Hund',
      'und',
      'hunt',
    ]);
    expect(
      heardGuesses(
        [],
        [
          'ja',
        ],
      ),
    ).toEqual([
      'ja',
    ]);
  });

  it('checks a partial guess when Android ends a short word with no match', () => {
    expect(
      outcomeOnError('no-speech', [
        'ja',
      ]),
    ).toEqual({
      type: 'heard',
      alternatives: [
        'ja',
      ],
    });
    expect(outcomeOnError('no-speech', [])).toEqual({
      type: 'nothing',
    });
    expect(
      outcomeOnError('aborted', [
        'ja',
      ]),
    ).toEqual({
      type: 'nothing',
    });
    expect(
      outcomeOnError('not-allowed', [
        'ja',
      ]),
    ).toEqual({
      type: 'denied',
    });
    expect(outcomeOnError('network', [])).toEqual({
      type: 'unavailable',
    });
  });

  it('says it is ready only once the recognizer starts, and a partial guess answers the word', async () => {
    const module = fakeModule();
    const onDone = vi.fn<(outcome: ListenOutcome) => void>();
    const onReady = vi.fn();
    listenWith(module, 'German', 'Hund', onDone, onReady);
    await flush();
    expect(module.start).toHaveBeenCalledOnce();
    expect(onReady).not.toHaveBeenCalled();

    module.fire('start');
    expect(onReady).toHaveBeenCalledOnce();

    module.fire('result', {
      isFinal: false,
      results: [
        {
          transcript: 'Hund',
        },
      ],
    });
    module.fire('error', {
      error: 'no-speech',
    });
    expect(onDone).toHaveBeenCalledWith({
      type: 'heard',
      alternatives: [
        'Hund',
      ],
    });
    const outcome = onDone.mock.calls[0][0];
    expect(outcome.type === 'heard' && checkSpokenAnswer(outcome.alternatives, 'Hund')).toBe(true);
  });

  it('does not start when stopped while asking for the microphone', async () => {
    const module = fakeModule();
    const onDone = vi.fn();
    const stop = listenWith(module, 'German', 'Hund', onDone);
    stop();
    await flush();
    expect(module.start).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith({
      type: 'nothing',
    });
  });
});

describe('right as soon as it is heard, without waiting for the silence after it', () => {
  const listen = async () => {
    const module = fakeModule();
    const onDone = vi.fn<(outcome: ListenOutcome) => void>();
    listenWith(module, 'French', 'donne', onDone, undefined, {
      onPartial: (_text, alternatives) => checkSpokenAnswer(alternatives, 'donne'),
    });
    await flush();
    const say = (...words: string[]) => module.fire('result', { isFinal: false, results: words.map((transcript) => ({ transcript })) });
    return { module, onDone, say };
  };

  it('ends listening on the partial guess that has the word, even as a second guess', async () => {
    const { module, onDone, say } = await listen();
    say('Dawn', 'Donne');
    expect(onDone).toHaveBeenCalledExactlyOnceWith({ type: 'heard', alternatives: ['Dawn', 'Donne'] });
    expect(module.abort).toHaveBeenCalledOnce();
    module.fire('error', { error: 'aborted' });
    module.fire('end');
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('keeps listening on a partial guess that is not the word yet', async () => {
    const { module, onDone, say } = await listen();
    say('Do');
    expect(onDone).not.toHaveBeenCalled();
    expect(module.abort).not.toHaveBeenCalled();
    say('Donne');
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('is how the speaking quizzes listen, a whole line once all of it is said', () => {
    const src = (file: string) => readFileSync(join(__dirname, '..', 'src', 'components', file), 'utf8');
    expect(src('SpeakWord.tsx')).toContain('return line ? allSaid === true : checkSpokenAnswer(alternatives, latest.current.word);');
    expect(src('SayLine.tsx')).toContain('return saidRef.current.size + liveRef.current.size === words.length;');
  });
});

describe('live Heard for a single word (LYR-438)', () => {
  it('shows each partial guess in the Heard box while listening', () => {
    const speak = readFileSync(join(__dirname, '..', 'src', 'components', 'SpeakWord.tsx'), 'utf8');
    expect(speak).toMatch(/const allSaid = hearLive\(text\);/);
    expect(speak).toMatch(/liveWord: line \? null : live/);
    expect(speak).toMatch(/speech\.listening \? speech\.liveWord : speech\.heardTry/);
  });
});

describe('LYR-511: the locale an iPhone listens in', () => {
  // What SFSpeechRecognizer.supportedLocales() lists. expo-speech-recognition refuses any other tag, a bare "en" too
  const APPLE = new Set(
    (
      'nl-NL es-MX fr-FR zh-TW it-IT vi-VN fr-CH es-CL en-ZA ko-KR ca-ES ro-RO en-PH es-419 en-CA en-SG en-IN en-NZ ' +
      'it-CH fr-CA hi-IN da-DK de-AT pt-BR yue-CN zh-CN sv-SE hi-IN-translit es-ES ar-SA hu-HU fr-BE en-GB ja-JP zh-HK ' +
      'fi-FI tr-TR nb-NO en-ID en-SA pl-PL ms-MY cs-CZ el-GR id-ID hr-HR en-AE he-IL ru-RU wuu-CN de-DE de-CH en-AU ' +
      'nl-BE th-TH pt-PT sk-SK en-US en-IE es-CO hi-Latn uk-UA es-US'
    ).split(' '),
  );

  it('names a locale the iPhone has for every language it can recognize', () => {
    const missing = LANGUAGES.filter((l) => !APPLE.has(speechLocale(l.name, 'ios'))).map((l) => l.code);
    // Apple has none for these, so they stay "can't recognize speech"
    const bases = new Set([...APPLE].map((tag) => tag.split('-')[0]));
    expect(missing.filter((code) => bases.has(code))).toEqual([]);
    expect(speechLocale('English', 'ios')).toBe('en-US');
    expect(speechLocale('de', 'ios')).toBe('de-DE');
    expect(speechLocale('Norwegian', 'ios')).toBe('nb-NO');
    expect(speechLocale('Chinese', 'ios')).toBe('zh-CN');
    expect(speechLocale('Cantonese', 'ios')).toBe('zh-HK');
    expect(speechLocale('Latin', 'ios')).toBe('la');
  });

  it('is what the recognizer is started with, for a word and for a whole line', () => {
    expect(listenOptions('Italian', 'ciao', {}, 'ios').lang).toBe('it-IT');
    expect(listenOptions('Italian', 'ciao bella', { line: true }, 'ios').lang).toBe('it-IT');
  });

  it('leaves Android and the web as they were', () => {
    for (const os of ['android', 'web']) {
      for (const { code, name } of LANGUAGES) {
        const before = code === 'zh' ? 'zh-CN' : code === 'yue' ? 'yue-HK' : code;
        expect(speechLocale(name, os)).toBe(before);
        expect(speechLocale(code, os)).toBe(before);
      }
    }
  });
});
