import { speak } from '../src/services/textToSpeech.web';

function fakeSynth(state: { speaking: boolean; pending: boolean }) {
  return {
    ...state,
    cancel: jest.fn(),
    speak: jest.fn(),
    getVoices: () => [{ lang: 'de-DE' }],
    addEventListener: jest.fn(),
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('web speak', () => {
  beforeEach(() => {
    (globalThis as any).SpeechSynthesisUtterance = function (this: any, text: string) {
      this.text = text;
    };
  });
  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).SpeechSynthesisUtterance;
  });

  it('does not cancel when nothing is speaking (the cancel clicks on Firefox for macOS)', async () => {
    const synth = fakeSynth({ speaking: false, pending: false });
    (globalThis as any).window = { speechSynthesis: synth };
    const stop = speak('Tag', 'de', () => {});
    await flush();
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.cancel).not.toHaveBeenCalled();
    stop();
  });

  it('cancels a voice that is still speaking before starting the next', async () => {
    const synth = fakeSynth({ speaking: true, pending: false });
    (globalThis as any).window = { speechSynthesis: synth };
    const stop = speak('Tag', 'de', () => {});
    await flush();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    stop();
  });
});
