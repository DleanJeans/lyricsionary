import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  heardGuesses,
  type ListenOutcome,
  listenOptions,
  listenWith,
  outcomeOnError,
} from '../src/services/speechRecognition';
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

describe('live Heard for a single word (LYR-438)', () => {
  it('shows each partial guess in the Heard box while listening', () => {
    const speak = readFileSync(join(__dirname, '..', 'src', 'components', 'SpeakWord.tsx'), 'utf8');
    expect(speak).toMatch(/\{ line, onPartial: hearLive \}/);
    expect(speak).toMatch(/liveWord: line \? null : live/);
    expect(speak).toMatch(/speech\.listening \? speech\.liveWord : speech\.heardTry/);
  });
});
