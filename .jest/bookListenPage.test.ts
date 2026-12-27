import { readFileSync } from 'node:fs';
import { readRowSig } from '../src/utils/books/readRows';
import { createWordPicks } from '../src/utils/wordPicks';
import { readerBackStep } from '../src/utils/books/readerHeader';
import { speak } from '../src/services/textToSpeech.web';

const paragraphs = [['Le chat dort.', 'Il rêve.'], ["L'homme marche."]];
const none = { selected: null, foundParagraph: null, loadingWords: new Set<string>() };

describe('the page while the voice reads it (LYR-419)', () => {
  it('draws again only the row of the sentence, and the one that says it beside', () => {
    const said = { ...none, saidLine: 1, saidBeside: new Set(['4.0']) };
    expect(readRowSig({ a: [0], b: [3], lines: false }, paragraphs, said)).toBe('v1');
    expect(readRowSig({ a: [1], b: [4], lines: false }, paragraphs, said)).toBe('b4.0');
    expect(readRowSig({ a: [1], b: [5], lines: false }, paragraphs, said)).toBe('');
  });

  it('moves the lit word without drawing the line, and tells only its lines', () => {
    const picks = createWordPicks<string>();
    const here = vi.fn();
    const there = vi.fn();
    picks.onWord('', 1, here);
    picks.onWord('', 2, there);
    picks.say({ line: 1, token: 0 });
    picks.say({ line: 1, token: 0 });
    expect([picks.isSaid(1, 0), picks.isSaid(1, 2), here.mock.calls.length, there.mock.calls.length]).toEqual([true, false, 1, 0]);
    picks.say({ line: 2, token: 4 });
    expect([picks.isSaid(1, 0), picks.isSaid(2, 4), here.mock.calls.length, there.mock.calls.length]).toEqual([false, true, 2, 1]);
    picks.say(null);
    expect(picks.isSaid(2, 4)).toBe(false);
  });

  it('offers Listen from here only while Listen is on', () => {
    const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    expect(source).toMatch(/const listenHere = [^;]*!listening\.on \? undefined : listenFromWord;/);
  });

  it('closes its settings first on Back', () => {
    expect(readerBackStep({ listenOpen: true, settingsOpen: false, settingsClosing: false, selected: true, markMode: false, searchOpen: false })).toBe('listen');
  });

  it("keeps the player's state out of what every row is drawn with", () => {
    const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    const drawKey = source.slice(source.indexOf('const drawKey = useMemo('), source.indexOf('const rowSig = '));
    expect(drawKey).not.toMatch(/listening|saidBeside/);
    expect(source).toMatch(/const cellsKey = useMemo\([^;]*listening\.line, saidBeside\]\)/);
  });
});

describe('the browser reading a sentence (LYR-419)', () => {
  let spoken: any;
  beforeEach(() => {
    vi.stubGlobal('SpeechSynthesisUtterance', function (this: any, text: string) {
      this.text = text;
    });
    vi.stubGlobal('window', { speechSynthesis: { speaking: false, pending: false, cancel: vi.fn(), speak: (u: any) => (spoken = u), getVoices: () => [{ lang: 'de-DE' }], addEventListener: vi.fn() } });
  });
  afterEach(() => void vi.unstubAllGlobals());
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('gets the speed, and tells the words and why it ended', async () => {
    const onDone = vi.fn();
    const onWord = vi.fn();
    const stop = speak('Guten Tag.', 'de', onDone, { rate: 0.6, onWord });
    await flush();
    expect(spoken.rate).toBe(0.6);
    spoken.onboundary({ name: 'word', charIndex: 6 });
    spoken.onboundary({ name: 'sentence', charIndex: 0 });
    expect(onWord.mock.calls).toEqual([[6]]);
    spoken.onerror({ error: 'network' });
    expect(onDone.mock.calls).toEqual([['error']]);
    stop();
  });

  it('tells a text that another one cut it off', async () => {
    const first = vi.fn();
    speak('Eins.', 'de', first);
    await flush();
    const stop = speak('Zwei.', 'de', () => {});
    expect(first.mock.calls).toEqual([['stopped']]);
    stop();
  });
});
