import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { WordEntry } from '../src/types';
import { audioState, loadedAudio, moveReadyFirst, preloadAudio, resetAudioPreload } from '../src/utils/audioPreload';
import { QUICK_LISTEN_TYPES, QUICK_READ_TYPES, quickListenItem, quickQuizWords, quickReadItem, quickSaysItself } from '../src/utils/quickQuiz';
import { setDeviceVoices } from '../src/utils/voiceAvailable';

// LYR-555: the Quick quiz also asks by ear, and listening quizzes' sounds are loaded ahead
const word = (text: string, definition: string): WordEntry => ({
  id: text,
  word: text,
  language: 'fr',
  pronunciation: '',
  contexts: [{ context: `Je vois ${text}`, definition, songId: 's1' }],
  lastLookedUp: 0,
  savedAt: 0,
  audio: [{ title: '', url: `https://upload.wikimedia.org/${text}.mp3`, label: 'FR' }],
  // Meaning is begun, which is what unlocks Listening
  quizTypes: { meaning: { correct: true, at: Date.now() } },
});
const french = [word('porte', 'door'), word('chat', 'cat'), word('chien', 'dog'), word('pomme', 'apple'), word('lune', 'moon')];

afterEach(() => {
  resetAudioPreload();
  setDeviceVoices(null);
  vi.unstubAllGlobals();
});

describe('quick quiz by ear', () => {
  it('asks Meaning from audio and Hear the word, apart from the questions to read', () => {
    expect(quickQuizWords(french, Date.now(), () => false).get('fr')).toHaveLength(5);
    const seen = new Set<string>();
    for (const r of [0.1, 0.9]) {
      const item = quickListenItem(french, french, [], Date.now(), () => r)!;
      expect(item.listen).toBe(true);
      seen.add(item.typeId!);
    }
    expect([...seen].sort()).toEqual([...QUICK_LISTEN_TYPES].sort());
    for (let i = 0; i < 20; i++) expect(QUICK_READ_TYPES).toContain(quickReadItem(french, french, [])!.typeId);
  });

  it('asks nothing by ear about a word that cannot be heard', () => {
    const silent = french.map((w) => ({ ...w, audio: [] }));
    expect(quickListenItem(silent, silent, [])).toBeNull();
  });
});

describe('the Quick quiz says the word by itself (LYR-656)', () => {
  const asked = { listen: false, answered: false, heard: false, hidden: false };

  it('says one asked by ear as it starts, and not again once answered', () => {
    expect(quickSaysItself({ ...asked, listen: true })).toBe(true);
    expect(quickSaysItself({ ...asked, listen: true, answered: true })).toBe(false);
  });

  it('says a picked one only once answered', () => {
    expect(quickSaysItself(asked)).toBe(false);
    expect(quickSaysItself({ ...asked, answered: true })).toBe(true);
    expect(quickSaysItself({ ...asked, answered: true, silent: true })).toBe(false);
  });

  it('says it once, and nothing behind a closed sidebar', () => {
    expect(quickSaysItself({ ...asked, listen: true, heard: true })).toBe(false);
    expect(quickSaysItself({ ...asked, answered: true, hidden: true })).toBe(false);
  });
});

describe('listening quizzes loaded ahead', () => {
  it("downloads the word's recording once and hands the copy to the players", async () => {
    const fetched = vi.fn(async () => ({ ok: true, blob: async () => ({}) }));
    vi.stubGlobal('fetch', fetched);
    vi.stubGlobal('document', {});
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:porte', revokeObjectURL: () => {} });
    const [porte] = french;
    expect(audioState(porte)).toBeUndefined();
    const first = preloadAudio(porte);
    expect(audioState(porte)).toBe('loading');
    expect(await first).toBe('ready');
    await preloadAudio(porte);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(loadedAudio(porte.audio![0].url)).toBe('blob:porte');
  });

  it('fails a recording that will not come, unless a voice can say the word', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    expect(await preloadAudio(french[0])).toBe('failed');
    setDeviceVoices([{ lang: 'fr-FR' }]);
    expect(await preloadAudio(french[1])).toBe('ready');
    expect(audioState({ ...french[2], audio: [] })).toBe('ready');
  });

  it('gives up on one that hangs', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    const result = preloadAudio(french[0]);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await result).toBe('failed');
    vi.useRealTimers();
  });

  it('lets a quiz that can be shown go before one still loading, which follows it', () => {
    const ready = (q: string) => !q.startsWith('loading');
    expect(moveReadyFirst(['asked', 'loading', 'read', 'last'], 1, ready)).toEqual(['asked', 'read', 'loading', 'last']);
    expect(moveReadyFirst(['asked', 'loading1', 'loading2', 'read'], 1, ready)).toEqual(['asked', 'read', 'loading1', 'loading2']);
    const only = ['asked', 'loading1', 'loading2'];
    expect(moveReadyFirst(only, 1, ready)).toBe(only);
  });

  it('is what Next in a Review and the Quick quiz go by', () => {
    const src = (file: string) => readFileSync(join(__dirname, '../src/components', file), 'utf8');
    expect(src('ReviewSession.tsx')).toContain('moveReadyFirst(prev, at');
    expect(src('QuickQuiz.tsx')).toContain("Can't listen now");
    expect(src('AudioPlayer.web.tsx')).toContain('loadedAudio(url)');
  });
});
