/**
 * Listen in Read (LYR-419): what the voice says of a book and in which order. It goes by the book's text, not by
 * the rows drawn on the page, so it never stops at the end of what the page has drawn so far.
 */
import { bookLineIndex } from './place';
import type { SpeakOptions, SpeechEnd } from '../speechFallback';

export interface ListenPlace {
  chapter: number;
  paragraph: number;
  sentence: number;
}

export interface ListenChapter {
  title: string;
  paragraphs: string[][];
}

/** The voice's speeds: every step from the slowest to the fastest, which every device and browser voice takes */
export const SPEED_MIN = 0.5;
export const SPEED_MAX = 1.5;
export const SPEED_STEP = 0.05;
/** The five quick speeds of the speed dialog, until you change them */
export const DEFAULT_SPEEDS = [0.6, 0.75, 0.9, 1, 1.2];
/** A speed on a step and in range, without the 0.7000000000000001 of adding steps */
export const snapSpeed = (rate: number) => Math.round(Math.max(SPEED_MIN, Math.min(SPEED_MAX, rate)) * 20) / 20;
/** Saved quick speeds read back: the same number of them as the defaults, or the defaults */
export const validSpeeds = (saved: unknown): number[] =>
  Array.isArray(saved) && saved.length === DEFAULT_SPEEDS.length && saved.every((r) => Number.isFinite(r)) ? saved.map(snapSpeed) : DEFAULT_SPEEDS;
/** Seconds of quiet after each sentence, e.g. to say it after the voice */
export const LISTEN_PAUSES = [0, 1, 2, 4];

/** Between a chapter's end and the next one */
export const CHAPTER_GAP_MS = 2000;
/** Back pressed again this soon goes to the sentence before; once, it says the sentence again */
export const BACK_TWICE_MS = 1500;
/** A voice that is still going after this long, on top of the time its text takes, has got stuck */
const STUCK_MS = 10000;
/** Sentences in a row that end as soon as they start: the voice says nothing at all */
const SILENT_ENDS = 4;
const SILENT_MS = 40;

/** "* * *" and "—" have nothing to say */
export const isSpeakable = (text: string | undefined): boolean => !!text && /[\p{L}\p{N}]/u.test(text);

const spoken = new WeakMap<string[][], number[]>();
/** The chapter's sentences with something to say, in order, as line numbers (bookLineIndex) */
export function spokenLines(paragraphs: string[][]): number[] {
  let lines = spoken.get(paragraphs);
  if (!lines) {
    lines = paragraphs.flatMap((sentences, p) => sentences.flatMap((text, s) => (isSpeakable(text) ? [bookLineIndex(p, s)] : [])));
    spoken.set(paragraphs, lines);
  }
  return lines;
}

export const placeLine = (place: { paragraph: number; sentence: number }) => bookLineIndex(place.paragraph, place.sentence);
const placeOf = (chapter: number, line: number): ListenPlace => ({ chapter, paragraph: Math.floor(line / 1000), sentence: line % 1000 });

/** The first sentence to say at or after a place in its chapter; the chapter's last one past its end; null for one with nothing to say */
export function placeAt(chapters: ListenChapter[], chapter: number, paragraph: number, sentence = 0): ListenPlace | null {
  const lines = spokenLines(chapters[chapter]?.paragraphs ?? []);
  const from = bookLineIndex(paragraph, sentence);
  const line = lines.find((l) => l >= from) ?? lines[lines.length - 1];
  return line === undefined ? null : placeOf(chapter, line);
}

/** The sentence after (1) or before (-1) in the same chapter, or null at its end */
export function placeBeside(chapters: ListenChapter[], place: ListenPlace, by: 1 | -1): ListenPlace | null {
  const lines = spokenLines(chapters[place.chapter]?.paragraphs ?? []);
  const line = lines[lines.indexOf(placeLine(place)) + by];
  return line === undefined ? null : placeOf(place.chapter, line);
}

/** The next chapter's first sentence, past chapters with nothing to say; null after the book's last */
export function nextChapterStart(chapters: ListenChapter[], chapter: number): ListenPlace | null {
  for (let c = chapter + 1; c < chapters.length; c++) {
    const start = placeAt(chapters, c, 0);
    if (start) return start;
  }
  return null;
}

const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * A chapter's title, said before its text; null when the page starts with it anyway, or when the book names no
 * title and the app numbered the chapter ("Chapter 3", which a German voice would read out as German)
 */
export function titleToSay(chapter: ListenChapter | undefined): string | null {
  if (!chapter || !isSpeakable(chapter.title) || /^Chapter \d+$/.test(chapter.title)) return null;
  const title = letters(chapter.title);
  const start = letters(chapter.paragraphs.slice(0, 3).flat().join(' ').slice(0, title.length * 2 + 80));
  return start.startsWith(title) || title.startsWith(letters(chapter.paragraphs[0]?.join(' ') ?? '') || '\0') ? null : chapter.title;
}

/**
 * A sentence in pieces a voice can take: Chrome's online voices go quiet after about 15 seconds, and Android
 * refuses very long text. Cut after a comma or the like, else at a space. `at` is where each piece starts.
 */
export function speechPieces(text: string, max: number): { text: string; at: number }[] {
  const out: { text: string; at: number }[] = [];
  let at = 0;
  while (text.length - at > max) {
    const part = text.slice(at, at + max);
    const clause = Math.max(...[',', ';', ':', '—', '–', '，', '、', '；'].map((mark) => part.lastIndexOf(mark)));
    const space = part.lastIndexOf(' ');
    const cut = clause > max / 3 ? clause + 1 : space > 0 ? space + 1 : max;
    out.push({ text: text.slice(at, at + cut), at });
    at += cut;
  }
  out.push({ text: text.slice(at), at });
  return out.filter((piece) => isSpeakable(piece.text));
}

/** Which token of a drawn line holds the character the voice is at; spaces count for the word after them */
export function tokenAt(tokens: string[], ends: number[], at: number): number | null {
  let token = ends.findIndex((end) => end > at);
  while (token >= 0 && token < tokens.length && !isSpeakable(tokens[token])) token++;
  return token >= 0 && token < tokens.length ? token : null;
}

/** Where a sentence sits in its drawn row, as shares of the row's height, by the text before it */
export function shareOfRow(paragraphs: string[][], row: number[], line: number): { from: number; to: number } {
  let before = 0;
  let own = 0;
  let total = 0;
  for (const p of row) {
    (paragraphs[p] ?? []).forEach((text, s) => {
      const l = bookLineIndex(p, s);
      if (l < line) before += text.length;
      else if (l === line) own = text.length;
      total += text.length;
    });
  }
  return total ? { from: before / total, to: (before + own) / total } : { from: 0, to: 1 };
}

export interface ListenState {
  status: 'off' | 'playing' | 'paused';
  place: ListenPlace | null;
  /** What it's saying: the sentence, its translation, or on the way to the next chapter, that chapter's title */
  part: 'book' | 'version' | 'turning';
  /** Paused by a tapped word: it goes on when the word is closed */
  held: boolean;
}

export const NOT_LISTENING: ListenState = { status: 'off', place: null, part: 'book', held: false };

export interface ListenSettings {
  rate: number;
  pause: number;
  /** The translation is said after each sentence */
  withVersion: boolean;
  nextChapter: boolean;
}

export interface ListenDeps {
  chapters: () => ListenChapter[];
  /** The book's language as a voice's tag, and its translation's when a voice can say it */
  lang: () => string;
  versionLang: () => string | null;
  versionOf: (place: ListenPlace) => string | null;
  settings: () => ListenSettings;
  speak: (text: string, lang: string, onDone: (why: SpeechEnd) => void, options: SpeakOptions) => () => void;
  /** The longest text the voice takes in one go */
  pieceLength: number;
  onChange: (state: ListenState) => void;
  /** The character of the sentence the voice is at; null when it isn't saying one */
  onWord: (line: number, at: number | null) => void;
  openChapter: (chapter: number) => void;
  /** The voice said nothing or gave up */
  onFail: () => void;
}

export type BookListener = ReturnType<typeof createBookListener>;

/** Reads a book aloud sentence by sentence. One speech at a time: whatever it starts ends what it did before */
export function createBookListener(deps: ListenDeps) {
  let state = NOT_LISTENING;
  let stopVoice: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Goes up with each speech and stop, so an answer from an earlier one counts for nothing */
  let turn = 0;
  let lastBack = -Infinity;
  let silent = 0;
  /** Where in the sentence the voice is, for going on from there at another speed */
  let wordAt = 0;
  /** The first sentence after Play may warn about a muted phone */
  let warned = false;

  const change = (next: Partial<ListenState>) => {
    state = { ...state, ...next };
    deps.onChange(state);
  };
  const quiet = () => {
    turn++;
    clearTimeout(timer);
    stopVoice?.();
    stopVoice = null;
  };
  const after = (ms: number, then: () => void) => {
    const mine = turn;
    timer = setTimeout(() => mine === turn && then(), ms);
  };
  const fail = () => {
    pause();
    deps.onFail();
  };

  /** Says a text piece by piece, then goes on with `then` */
  const say = (text: string, lang: string, then: () => void, onWord?: (at: number) => void) => {
    const mine = turn;
    const { rate } = deps.settings();
    const pieces = speechPieces(text, deps.pieceLength);
    const next = (i: number) => {
      const piece = pieces[i];
      if (!piece) return then();
      const began = Date.now();
      let over = false;
      const ended = (why: SpeechEnd) => {
        if (mine !== turn || over) return;
        over = true;
        clearTimeout(timer);
        // A word's own voice took over: it's not talked over
        if (why === 'stopped') return pause();
        silent = why === 'error' ? SILENT_ENDS : Date.now() - began < SILENT_MS && piece.text.length > 3 ? silent + 1 : 0;
        if (silent >= SILENT_ENDS) {
          silent = 0;
          return fail();
        }
        next(i + 1);
      };
      stopVoice = deps.speak(piece.text, lang, ended, {
        rate,
        quiet: warned,
        onWord: onWord && ((at) => mine === turn && !over && onWord(piece.at + at)),
      });
      warned = true;
      if (!over && mine === turn) {
        const mineToo = stopVoice;
        timer = setTimeout(() => {
          if (mine !== turn || over) return;
          mineToo();
          ended('done');
        }, STUCK_MS + (piece.text.length * 200) / Math.min(rate, 1));
      }
    };
    next(0);
  };

  /** Says the sentence at `place`, from a character of it on */
  const saySentence = (place: ListenPlace, from = 0) => {
    quiet();
    const text = deps.chapters()[place.chapter]?.paragraphs[place.paragraph]?.[place.sentence] ?? '';
    const line = placeLine(place);
    wordAt = from;
    change({ status: 'playing', place, part: 'book', held: false });
    deps.onWord(line, null);
    say(text.slice(from), deps.lang(), () => sayVersion(place), (at) => {
      wordAt = from + at;
      deps.onWord(line, wordAt);
    });
  };

  const sayVersion = (place: ListenPlace) => {
    const lang = deps.settings().withVersion ? deps.versionLang() : null;
    const text = lang && deps.versionOf(place);
    const next = placeBeside(deps.chapters(), place, 1);
    // One sentence of the translation can say two of the book's: it's said once, after the last of them
    if (!lang || !text || !isSpeakable(text) || (next && deps.versionOf(next) === text)) return rest(place);
    deps.onWord(placeLine(place), null);
    change({ part: 'version' });
    say(text, lang, () => rest(place));
  };

  const rest = (place: ListenPlace) => {
    deps.onWord(placeLine(place), null);
    const { pause: seconds } = deps.settings();
    if (seconds > 0) after(seconds * 1000, () => goOn(place));
    else goOn(place);
  };

  const goOn = (place: ListenPlace) => {
    const next = placeBeside(deps.chapters(), place, 1);
    if (next) saySentence(next);
    else if (deps.settings().nextChapter) turnTo(nextChapterStart(deps.chapters(), place.chapter));
    else stop();
  };

  /** The chapter's end: a moment of quiet, the next chapter opens, its title and its text */
  const turnTo = (next: ListenPlace | null) => {
    if (!next) return stop();
    quiet();
    change({ part: 'turning' });
    after(CHAPTER_GAP_MS, () => {
      change({ status: 'playing', place: next, part: 'turning' });
      deps.openChapter(next.chapter);
      const title = titleToSay(deps.chapters()[next.chapter]);
      if (title) say(title, deps.lang(), () => saySentence(next));
      else saySentence(next);
    });
  };

  const stop = () => {
    quiet();
    deps.onWord(-1, null);
    if (state.status !== 'off') change(NOT_LISTENING);
  };

  const pause = (held = false) => {
    if (state.status !== 'playing') return;
    quiet();
    if (state.place) deps.onWord(placeLine(state.place), null);
    change({ status: 'paused', part: 'book', held });
  };

  const play = () => {
    if (state.status !== 'paused' || !state.place) return;
    warned = false;
    saySentence(state.place);
  };

  return {
    state: () => state,
    start: (place: ListenPlace | null) => {
      if (!place) return;
      warned = false;
      silent = 0;
      saySentence(place);
    },
    stop,
    pause: () => pause(),
    play,
    toggle: () => (state.status === 'playing' ? pause() : play()),
    next: () => {
      const { place } = state;
      if (!place) return;
      const next = placeBeside(deps.chapters(), place, 1);
      if (next) saySentence(next);
      else if (state.part !== 'turning') {
        const chapter = nextChapterStart(deps.chapters(), place.chapter);
        if (!chapter) return;
        deps.openChapter(chapter.chapter);
        saySentence(chapter);
      }
    },
    /** Says the sentence again; pressed twice quickly, the one before */
    back: () => {
      const { place } = state;
      if (!place) return;
      const now = Date.now();
      const twice = now - lastBack < BACK_TWICE_MS;
      lastBack = now;
      saySentence((twice && placeBeside(deps.chapters(), place, -1)) || place);
    },
    /** A new speed: the sentence goes on from the word the voice was at */
    changed: () => {
      if (state.status === 'playing' && state.part === 'book' && state.place) saySentence(state.place, wordAt);
    },
    /** A word was tapped: quiet until it's closed */
    hold: () => pause(true),
    release: () => {
      if (state.held) play();
    },
    /** The reader opened another place: the voice goes there too, or waits there when paused */
    moveTo: (place: ListenPlace | null) => {
      if (state.status === 'off') return;
      if (!place) return stop();
      if (state.status === 'playing') return saySentence(place);
      deps.onWord(placeLine(place), null);
      change({ place, held: false });
    },
  };
}
