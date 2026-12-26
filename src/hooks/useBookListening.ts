import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AppState, Platform } from 'react-native';
import type { ReaderListHandle } from '../components/ReaderList';
import type { LyricLineLayout } from '../components/LyricLineWords';
import { canSpeak, hasTextToSpeech, speak } from '../services/textToSpeech';
import { useBookSettings } from '../store/useBookSettings';
import type { BookText } from '../types';
import { countWhileReadingAloud } from '../utils/inUse';
import type { ParagraphPair } from '../utils/books/align';
import { createBookListener, NOT_LISTENING, placeAt, placeLine, shareOfRow, spokenLines, tokenAt, type ListenPlace, type ListenState } from '../utils/books/listen';
import { keepScreenOn } from '../utils/keepAwake';
import { speechLang } from '../utils/speechFallback';
import type { WordPicks } from '../utils/wordPicks';

/** Chrome's online voices stop after about 15 seconds; Android takes 4000 characters */
const PIECE_LENGTH = Platform.OS === 'web' ? 200 : 3500;
/** The room kept above the sentence the page scrolls to */
const HEADROOM = 80;
/** After the app scrolls the page: its scroll events are still coming in */
const OWN_SCROLL_MS = 800;
/** After a hand on the page: it's still being scrolled, so the voice doesn't pull it back */
const HAND_MS = 1200;

/** Why the voice can't read this book: said in the Listening settings */
export type NoVoice = 'app' | 'language' | 'voice' | null;

interface Reader {
  /** Changes with the book, its text and the place it was opened at: the voice stops */
  opening: string | null;
  text: BookText | null;
  chapter: number;
  language: string | undefined;
  versionLanguage: string | undefined;
  /** What the version beside says for a line of the chapter shown */
  versionOf: (line: number) => string | null;
  focused: boolean;
  openChapter: (chapter: number) => void;
  picks: WordPicks<any>;
  /** How a drawn sentence was split into words */
  layoutOf: (line: number) => LyricLineLayout | undefined;
  listRef: RefObject<ReaderListHandle | null>;
  rows: ParagraphPair[];
  rowOf: number[];
  /** The first paragraph on screen */
  topParagraph: number;
  onNoVoice: () => void;
  onFail: () => void;
}

/** The voice that reads the book in Read (LYR-419): what it's at, the buttons' actions, and the page following it */
export function useBookListening(reader: Reader) {
  const latest = useRef(reader);
  latest.current = reader;
  const [state, setState] = useState<ListenState>(NOT_LISTENING);
  const [noVoice, setNoVoice] = useState<NoVoice>(null);
  const versionTag = useRef<string | null>(null);
  /** Where it was stopped, which the headset goes on from when it's on screen */
  const stoppedAt = useRef<ListenPlace | null>(null);

  const [listener] = useState(() =>
    createBookListener({
      chapters: () => latest.current.text?.chapters ?? [],
      lang: () => speechLang(latest.current.language ?? ''),
      versionLang: () => versionTag.current,
      versionOf: (place) => (place.chapter === latest.current.chapter ? latest.current.versionOf(placeLine(place)) : null),
      settings: () => {
        const s = useBookSettings.getState();
        return { rate: s.listenRate, pause: s.listenPause, withVersion: s.listenVersion, nextChapter: s.listenNextChapter };
      },
      speak,
      pieceLength: PIECE_LENGTH,
      onChange: (next) => {
        if (next.place) stoppedAt.current = next.place;
        setState(next);
      },
      onWord: (line, at) => {
        const { picks, layoutOf } = latest.current;
        const layout = at === null ? undefined : layoutOf(line);
        const token = layout ? tokenAt(layout.textWords, layout.tokenEnds, at!) : null;
        picks.say(token === null ? null : { line, token });
      },
      openChapter: (chapter) => latest.current.openChapter(chapter),
      onFail: () => latest.current.onFail(),
    }),
  );
  useEffect(() => listener.stop, [listener, reader.opening]);
  useEffect(() => () => void (stoppedAt.current = null), [reader.opening]);

  // The translation is said only by a voice of its own language
  const { versionLanguage } = reader;
  useEffect(() => {
    versionTag.current = null;
    if (!versionLanguage) return;
    let cancelled = false;
    const tag = speechLang(versionLanguage);
    canSpeak(tag).then(
      (yes) => !cancelled && yes && (versionTag.current = tag),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [versionLanguage]);

  const playing = state.status === 'playing';
  useEffect(() => (playing ? keepScreenOn() : undefined), [playing]);
  // Hearing counts as reading in the session's time, though nothing is touched
  useEffect(() => (playing ? countWhileReadingAloud() : undefined), [playing]);
  // Another screen of the app, or another app on a phone: it waits. A browser's tab goes on in the background
  useEffect(() => {
    if (!reader.focused) listener.pause();
  }, [listener, reader.focused]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (next) => next === 'background' && listener.pause());
    return () => sub.remove();
  }, [listener]);

  // The page follows the voice until the reader scrolls away from it
  const [away, setAway] = useState(false);
  const ownScroll = useRef(0);
  const hand = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  const shown = !!state.place && state.place.chapter === reader.chapter && state.part !== 'turning';
  const line = shown && state.place ? placeLine(state.place) : null;
  /** Where a sentence starts and ends on the page */
  const onPage = useCallback((of: number) => {
    const { rowOf, rows, text, chapter, listRef } = latest.current;
    const row = rowOf[Math.floor(of / 1000)];
    const place = row === undefined ? null : listRef.current?.rowPlace(row);
    if (!place || !rows[row]) return null;
    const share = shareOfRow(text?.chapters[chapter]?.paragraphs ?? [], rows[row].a, of);
    return { row, share, from: place.top + share.from * place.height, to: place.top + share.to * place.height, page: place.page };
  }, []);
  const scrollTo = useCallback((of: number) => {
    const at = onPage(of);
    if (!at) return;
    ownScroll.current = Date.now();
    latest.current.listRef.current?.scrollToRow(at.row, { animated: true, offset: (height) => at.share.from * height - HEADROOM });
  }, [onPage]);
  useEffect(() => {
    if (line === null || !playing || away || Date.now() - hand.current < HAND_MS) return;
    const at = onPage(line);
    // Still well in sight: the page stays, and moves on by about half of it at a time
    if (at && (at.from < 20 || at.to > at.page * 0.72)) scrollTo(line);
  }, [line, playing, away, onPage, scrollTo]);
  const looked = useCallback(() => {
    const { status, place } = listener.state();
    if (status === 'off' || !place || place.chapter !== latest.current.chapter) return setAway(false);
    if (Date.now() - hand.current > 5000) return;
    const at = onPage(placeLine(place));
    if (at) setAway(at.to < 0 || at.from > at.page - 24);
  }, [listener, onPage]);
  const onHand = useCallback(() => {
    hand.current = Date.now();
  }, []);
  const onScroll = useCallback(() => {
    if (listener.state().status === 'off') return;
    clearTimeout(settle.current);
    settle.current = setTimeout(looked, 200);
  }, [listener, looked]);
  const backToVoice = useCallback(() => {
    hand.current = 0;
    setAway(false);
    const { place } = listener.state();
    if (place && place.chapter === latest.current.chapter) scrollTo(placeLine(place));
    else if (place) latest.current.openChapter(place.chapter);
  }, [listener, scrollTo]);

  const start = useCallback(async (at?: number) => {
    const { text, language, chapter, topParagraph, onNoVoice } = latest.current;
    if (!text) return;
    const missing: NoVoice = !hasTextToSpeech() ? 'app' : !language || language.toLowerCase() === 'unknown' ? 'language' : (await canSpeak(speechLang(language)).catch(() => false)) ? null : 'voice';
    setNoVoice(missing);
    if (missing) return onNoVoice();
    const paragraphs = text.chapters[chapter]?.paragraphs ?? [];
    const inSight = (l: number) => {
      const place = onPage(l);
      return !!place && place.from > -10 && place.from < place.page - 40;
    };
    const before = stoppedAt.current;
    const lineAt = (l: number) => placeAt(text.chapters, chapter, Math.floor(l / 1000), l % 1000);
    const top = topParagraph * 1000;
    const first =
      at !== undefined
        ? lineAt(at)
        : before && before.chapter === chapter && inSight(placeLine(before))
          ? before
          : lineAt(spokenLines(paragraphs).find((l) => l >= top && inSight(l)) ?? top);
    hand.current = 0;
    setAway(false);
    listener.start(first);
  }, [listener, onPage]);

  const total = spokenLines(reader.text?.chapters[state.place?.chapter ?? -1]?.paragraphs ?? NO_TEXT).length;
  const index = useMemo(
    () => (state.place ? spokenLines(reader.text?.chapters[state.place.chapter]?.paragraphs ?? NO_TEXT).indexOf(placeLine(state.place)) + 1 : 0),
    [state.place, reader.text],
  );

  return {
    listener,
    on: state.status !== 'off',
    playing,
    held: state.held,
    /** The sentence it's at, while its chapter is shown */
    line,
    index,
    total,
    noVoice,
    away: away && state.status !== 'off',
    start,
    backToVoice,
    onHand,
    onScroll,
    /** Whether the page is moving because the voice went on, not by hand */
    isOwnScroll: () => Date.now() - ownScroll.current < OWN_SCROLL_MS,
  };
}

const NO_TEXT: string[][] = [];
