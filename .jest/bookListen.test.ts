import { createBookListener, nextChapterStart, placeAt, placeBeside, placeLine, shareOfRow, speechPieces, spokenLines, titleToSay, tokenAt, snapSpeed, validSpeeds, DEFAULT_SPEEDS, type ListenDeps, type ListenSettings, type ListenState } from '../src/utils/books/listen';
import type { SpeechEnd } from '../src/utils/speechFallback';
import { noVoiceHelp } from '../src/utils/books/listenVoice';
import { listenKey } from '../src/hooks/useListenKeys';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

const chapters = [
  { title: 'Erstes Kapitel', paragraphs: [['Eins.', 'Zwei.'], ['* * *'], ['Drei.']] },
  { title: 'Bild', paragraphs: [['—']] },
  { title: 'Zweites Kapitel', paragraphs: [['Vier.']] },
];

describe('what the voice reads of a book (LYR-419)', () => {
  it('goes from sentence to sentence, past rules with nothing to say', () => {
    expect(spokenLines(chapters[0].paragraphs)).toEqual([0, 1, 2000]);
    expect(placeBeside(chapters, { chapter: 0, paragraph: 0, sentence: 1 }, 1)).toEqual({ chapter: 0, paragraph: 2, sentence: 0 });
    expect(placeBeside(chapters, { chapter: 0, paragraph: 2, sentence: 0 }, 1)).toBeNull();
    expect(placeBeside(chapters, { chapter: 0, paragraph: 0, sentence: 0 }, -1)).toBeNull();
    expect(placeAt(chapters, 0, 1)).toEqual({ chapter: 0, paragraph: 2, sentence: 0 });
    expect(placeAt(chapters, 1, 0)).toBeNull();
  });

  it('goes on in the next chapter that has text, and ends with the book', () => {
    expect(nextChapterStart(chapters, 0)).toEqual({ chapter: 2, paragraph: 0, sentence: 0 });
    expect(nextChapterStart(chapters, 2)).toBeNull();
  });

  it("says a chapter's title only when its text doesn't and the book has one", () => {
    expect(titleToSay(chapters[2])).toBe('Zweites Kapitel');
    expect(titleToSay({ title: 'II. Der Weg', paragraphs: [['II.'], ['Der Weg'], ['Es regnete.']] })).toBeNull();
    expect(titleToSay({ title: 'Kapitel 3: Regen', paragraphs: [['Kapitel 3'], ['Es regnete.']] })).toBeNull();
    expect(titleToSay({ title: 'Chapter 3', paragraphs: [['Es regnete.']] })).toBeNull();
    expect(titleToSay({ title: 'Regen', paragraphs: [['—'], ['Es kam.']] })).toBe('Regen');
  });

  it('cuts a long sentence after a comma, losing no letter and keeping where each piece starts', () => {
    const text = 'Als Gregor Samsa eines Morgens erwachte, fand er sich in seinem Bett verwandelt, und er staunte.';
    const pieces = speechPieces(text, 50);
    expect(pieces.map((p) => p.text).join('')).toBe(text);
    expect(pieces[0].text.endsWith(',')).toBe(true);
    for (const piece of pieces) {
      expect(piece.text.length).toBeLessThanOrEqual(50);
      expect(text.slice(piece.at, piece.at + piece.text.length)).toBe(piece.text);
    }
    expect(speechPieces('x'.repeat(120), 50).map((p) => p.text.length)).toEqual([50, 50, 20]);
    expect(speechPieces('Kurz.', 50)).toEqual([{ text: 'Kurz.', at: 0 }]);
  });

  it("finds the drawn word the voice is at", () => {
    const tokens = ['«', ' ', 'Das', ' ', 'Haus.'];
    const ends = [1, 2, 5, 6, 11];
    expect([0, 2, 4, 5, 6, 10, 11].map((at) => tokenAt(tokens, ends, at))).toEqual([2, 2, 2, 4, 4, 4, null]);
  });

  it('knows how far down its row a sentence is', () => {
    expect(shareOfRow([['aaaa', 'bbbb'], ['cccccccc']], [0, 1], 1)).toEqual({ from: 0.25, to: 0.5 });
    expect(shareOfRow([[]], [0], 0)).toEqual({ from: 0, to: 1 });
  });

  it('keeps the speed on a step and in range, and five quick speeds (LYR-487)', () => {
    expect([0.1, 0.7 + 0.05, 0.92, 3].map(snapSpeed)).toEqual([0.5, 0.75, 0.9, 1.5]);
    expect(validSpeeds([0.5, 0.8, 0.85, 1, 9])).toEqual([0.5, 0.8, 0.85, 1, 1.5]);
    for (const broken of [undefined, {}, [1, 1.2], [0.6, 0.75, 'x', 1, 1.2]]) expect(validSpeeds(broken)).toEqual(DEFAULT_SPEEDS);
  });

  it('says what to do without a voice', () => {
    expect(noVoiceHelp('voice', 'Catalan')).toContain('no voice for Catalan');
  });

  it('takes Space and the arrows, but not while typing or on a button', () => {
    const on = { typing: false, button: false, modified: false };
    expect([' ', 'ArrowLeft', 'ArrowRight', 'a'].map((key) => listenKey(key, on))).toEqual(['toggle', 'back', 'next', null]);
    expect(listenKey(' ', { ...on, button: true })).toBeNull();
    expect(listenKey('ArrowLeft', { ...on, typing: true })).toBeNull();
    expect(listenKey('ArrowLeft', { ...on, modified: true })).toBeNull();
  });
});

describe('the voice reading a book (LYR-419)', () => {
  let said: { text: string; lang: string; end: (why?: SpeechEnd) => void; word?: (at: number) => void; rate?: number; stopped: boolean; quiet?: boolean }[];
  let settings: ListenSettings;
  let states: ListenState[];
  let words: [number, number | null][];
  let opened: number[];
  let failed: number;
  let versions: Record<number, string>;
  const make = (more: Partial<ListenDeps> = {}) =>
    createBookListener({
      chapters: () => chapters,
      lang: () => 'de',
      versionLang: () => 'en',
      versionOf: (place) => versions[placeLine(place)] ?? null,
      settings: () => settings,
      speak: (text, lang, onDone, { rate, onWord, quiet }) => {
        const speech = { text, lang, rate, quiet, word: onWord, stopped: false, end: (why: SpeechEnd = 'done') => (vi.advanceTimersByTime(500), onDone(why)) };
        said.push(speech);
        return () => void (speech.stopped = true);
      },
      pieceLength: 100,
      onChange: (state) => states.push(state),
      onWord: (line, at) => words.push([line, at]),
      openChapter: (chapter) => opened.push(chapter),
      onFail: () => failed++,
      ...more,
    });
  const last = () => said[said.length - 1];
  const texts = () => said.map((s) => s.text);
  beforeEach(() => {
    vi.useFakeTimers();
    said = [];
    states = [];
    words = [];
    opened = [];
    failed = 0;
    versions = {};
    settings = { rate: 1, pause: 0, withVersion: false, nextChapter: true };
  });
  afterEach(() => void vi.useRealTimers());

  it('reads on by itself, and into the next chapter after two seconds, title first', () => {
    const listener = make();
    listener.start(placeAt(chapters, 0, 0));
    last().end();
    last().end();
    expect(texts()).toEqual(['Eins.', 'Zwei.', 'Drei.']);
    last().end();
    vi.advanceTimersByTime(1900);
    expect(opened).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(opened).toEqual([2]);
    expect(last().text).toBe('Zweites Kapitel');
    last().end();
    expect(last().text).toBe('Vier.');
    last().end();
    expect(listener.state().status).toBe('off');
    expect(said.map((s) => !!s.quiet)).toEqual([false, true, true, true, true]);
  });

  it("stops at the chapter's end when it's told to", () => {
    settings.nextChapter = false;
    const listener = make();
    listener.start(placeAt(chapters, 0, 2));
    last().end();
    vi.advanceTimersByTime(5000);
    expect([listener.state().status, opened]).toEqual(['off', []]);
  });

  it('waits after each sentence as long as set', () => {
    settings.pause = 2;
    make().start(placeAt(chapters, 0, 0));
    last().end();
    vi.advanceTimersByTime(1900);
    expect(said).toHaveLength(1);
    vi.advanceTimersByTime(200);
    expect(last().text).toBe('Zwei.');
  });

  it('says the translation after the sentence, and one of two sentences once after both', () => {
    settings.withVersion = true;
    versions = { 0: 'One and two.', 1: 'One and two.', 2000: 'Three.' };
    make().start(placeAt(chapters, 0, 0));
    last().end();
    last().end();
    expect([last().text, last().lang]).toEqual(['One and two.', 'en']);
    last().end();
    last().end();
    expect(texts()).toEqual(['Eins.', 'Zwei.', 'One and two.', 'Drei.', 'Three.']);
  });

  it('pauses, and says the sentence from its start again', () => {
    const listener = make();
    listener.start(placeAt(chapters, 0, 0));
    last().end();
    listener.toggle();
    expect([listener.state().status, last().stopped]).toEqual(['paused', true]);
    // The stopped voice's late answer moves nothing
    last().end();
    expect(said).toHaveLength(2);
    listener.toggle();
    expect(last().text).toBe('Zwei.');
  });

  it('waits while a tapped word is open, but not once it was played or paused by hand', () => {
    const listener = make();
    listener.start(placeAt(chapters, 0, 0));
    listener.hold();
    expect(listener.state()).toMatchObject({ status: 'paused', held: true });
    listener.release();
    expect([listener.state().status, said.length]).toEqual(['playing', 2]);
    listener.pause();
    listener.hold();
    listener.release();
    expect(listener.state().status).toBe('paused');
  });

  it('goes back to the start of the sentence, and twice quickly to the one before', () => {
    const listener = make();
    listener.start(placeAt(chapters, 0, 2));
    listener.back();
    expect(last().text).toBe('Drei.');
    listener.back();
    expect(last().text).toBe('Zwei.');
    vi.advanceTimersByTime(2000);
    listener.back();
    expect(last().text).toBe('Zwei.');
    listener.next();
    expect(last().text).toBe('Drei.');
    listener.next();
    expect([opened, last().text]).toEqual([[2], 'Vier.']);
  });

  it('marks the words, and goes on at a new speed from the word it was at', () => {
    const long = [{ title: '', paragraphs: [['Das alte Haus steht noch.']] }];
    const listener = make({ chapters: () => long });
    listener.start(placeAt(long, 0, 0));
    last().word!(9);
    expect(words[words.length - 1]).toEqual([0, 9]);
    settings.rate = 0.6;
    listener.changed();
    expect([last().text, last().rate]).toEqual(['Haus steht noch.', 0.6]);
    last().word!(5);
    expect(words[words.length - 1]).toEqual([0, 14]);
  });

  it('goes quiet when something else speaks, and when the voice says nothing', () => {
    const listener = make();
    listener.start(placeAt(chapters, 0, 0));
    last().end('stopped');
    expect([listener.state().status, failed]).toEqual(['paused', 0]);
    listener.play();
    last().end('error');
    expect([listener.state().status, failed]).toEqual(['paused', 1]);
    // A voice that ends each sentence as it starts it: not raced through the book
    const mute = make({ speak: (text, _lang, onDone) => (said.push({ text } as any), onDone('done'), () => {}) , chapters: () => [{ title: '', paragraphs: Array.from({ length: 50 }, (_, i) => [`Satz ${i}.`]) }] });
    said = [];
    mute.start({ chapter: 0, paragraph: 0, sentence: 0 });
    expect([mute.state().status, said.length, failed]).toEqual(['paused', 4, 2]);
  });

  it('goes on when a voice never says it ended', () => {
    make().start(placeAt(chapters, 0, 0));
    vi.advanceTimersByTime(12000);
    expect([said[0].stopped, said[1].text]).toEqual([true, 'Zwei.']);
  });

  it('goes along to another chapter, playing or paused', () => {
    const listener = make();
    listener.moveTo(placeAt(chapters, 2, 0));
    expect(listener.state().status).toBe('off');
    listener.start(placeAt(chapters, 0, 0));
    listener.moveTo(placeAt(chapters, 2, 0));
    expect(last().text).toBe('Vier.');
    listener.pause();
    listener.moveTo(placeAt(chapters, 0, 0));
    expect([listener.state().status, listener.state().place?.chapter, last().text]).toEqual(['paused', 0, 'Vier.']);
    listener.moveTo(null);
    expect(listener.state().status).toBe('off');
  });
});
