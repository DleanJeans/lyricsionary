import { useEffect, useRef, useState } from 'react';
import { cleanLyricWord, isLyricWord, splitLyricTokens } from '../utils/cleanLyrics';
import { getWiktionaryDefinitions, getWiktionaryPronunciation } from '../utils/wiktionary';
import { wiktionaryRequestsWaiting } from '../utils/wiktionaryFetch';
import { hasPreloadedIpa, preloadedIpaKey, setPreloadedWord } from '../utils/preloadedIpa';
import { useLearnFrom } from '../utils/learnFrom';
import { meaningsKey } from '../utils/meaningsWiktionary';
import { isNativeLanguage } from '../utils/nativeLanguages';
import { normalizePartOfSpeech } from '../utils/partOfSpeech';

/** Lookups at once, and the pause before the next one starts, so Wiktionary isn't hammered */
const BATCH = 4;
const STAGGER_MS = 150;
/** At most one redraw of the reader this often while lookups come in */
const FLUSH_MS = 400;

/** The unsaved words of some paragraphs to look up, in reading order, each once */
export function wordsToPreload(
  paragraphs: string[][],
  isSaved: (word: string) => boolean,
  isSkipped: (word: string) => boolean,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const paragraph of paragraphs) {
    for (const sentence of paragraph) {
      for (const token of splitLyricTokens(sentence)) {
        if (!token.trim()) continue;
        const word = cleanLyricWord(token);
        if (!word || !isLyricWord(word) || /\p{N}/u.test(word) || word.includes(' ')) continue;
        const key = word.toLowerCase();
        if (seen.has(key) || isSaved(word) || isSkipped(word)) continue;
        seen.add(key);
        out.push(word);
      }
    }
  }
  return out;
}

/**
 * The reader's IPA and meanings for unsaved words (LYR-187), as Learn preloads them for a song's lines on screen:
 * looked up from Wiktionary for the paragraphs on screen and a few around them, kept in the same cache
 * (utils/preloadedIpa), so renderLyricLine shows them above the words. `version` goes up as they come in, and
 * `batches` has the words that did each time, so only the paragraphs with them are drawn again (LYR-515).
 */
export function useBookPreload({
  paragraphs,
  visible,
  languages,
  enabled,
  isSaved,
  isQuiet,
  isKnown,
  nativeLanguages = [],
  also = [],
}: {
  paragraphs: string[][];
  visible: { from: number; to: number } | null;
  languages: string[];
  enabled: boolean;
  isSaved: (word: string) => boolean;
  isQuiet: (word: string) => boolean;
  /** Words on the known list are looked up only while they're on screen (LYR-467) */
  isKnown: (word: string) => boolean;
  /** Words in these languages are never preloaded */
  nativeLanguages?: string[];
  /** Looked up first, e.g. océan of l'océan, which the paragraphs only have joined (LYR-473) */
  also?: string[];
}) {
  const alsoKey = also.join(' ');
  const [version, setVersion] = useState(0);
  const batches = useRef<string[][]>([]);
  // Words whose lookup started or ended since the page last heard of it
  const changed = useRef(new Set<string>());
  const pending = useRef(new Set<string>());
  const requested = useRef(new Set<string>());
  const queue = useRef<{ key: string; word: string; language: string }[]>([]);
  const active = useRef(0);
  const alive = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavedRef = useRef(isSaved);
  isSavedRef.current = isSaved;
  // Lookups that came in while the reader was out of sight wait for it: each one drew the whole page again behind
  // Word Details, holding up a press of Back (LYR-333)
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const missed = useRef(false);
  const isQuietRef = useRef(isQuiet);
  isQuietRef.current = isQuiet;
  const isKnownRef = useRef(isKnown);
  isKnownRef.current = isKnown;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      if (flushTimer.current) clearTimeout(flushTimer.current);
    };
  }, []);

  const language = languages[0];
  // Words are looked up again when the language is learned from another one, whose meanings aren't read yet
  const [learnFrom] = useLearnFrom();
  const readAs = meaningsKey(language ?? '');
  useEffect(() => requested.current.clear(), [readAs]);
  useEffect(() => {
    if (!enabled || !visible || !language || isNativeLanguage(language, nativeLanguages)) return;
    // What's on screen first, then a screen's worth below it
    const from = Math.max(0, visible.from);
    const to = Math.min(paragraphs.length - 1, visible.to + (visible.to - visible.from + 1));
    const shownTo = Math.min(to, visible.to);
    const preloadOf = (first: number, last: number, isSkipped: (word: string) => boolean) =>
      wordsToPreload(paragraphs.slice(first, last + 1), (w) => isSavedRef.current(w), (w) => isQuietRef.current(w) || isSkipped(w));
    const words = [...preloadOf(from, shownTo, () => false), ...preloadOf(shownTo + 1, to, (w) => isKnownRef.current(w))];
    queue.current = [...new Map([...(alsoKey ? alsoKey.split(' ') : []), ...words].map((word) => [word.toLowerCase(), word])).values()]
      .map((word) => ({ key: preloadedIpaKey(language, word), word, language }))
      .filter((job) => !hasPreloadedIpa(job.key) && !requested.current.has(job.key));

    const flushSoon = () => {
      if (flushTimer.current) return;
      flushTimer.current = setTimeout(() => {
        flushTimer.current = null;
        if (!enabledRef.current) missed.current = true;
        else if (alive.current && changed.current.size) {
          batches.current.push([...changed.current]);
          changed.current.clear();
          setVersion((v) => v + 1);
        }
      }, FLUSH_MS);
    };
    const pump = () => {
      if (!alive.current || timer.current || active.current >= BATCH) return;
      // Words the user tapped go first
      if (wiktionaryRequestsWaiting() > 0) {
        timer.current = setTimeout(() => {
          timer.current = null;
          pump();
        }, STAGGER_MS * 2);
        return;
      }
      const job = queue.current.shift();
      if (!job) return;
      requested.current.add(job.key);
      pending.current.add(job.key);
      changed.current.add(job.word);
      active.current++;
      flushSoon();
      Promise.all([
        getWiktionaryPronunciation(job.word, job.language).catch(() => null),
        getWiktionaryDefinitions(job.word, job.language).catch(() => null),
      ])
        .then(([pronunciation, definitions]) => {
          const definition = definitions?.[0];
          setPreloadedWord(job.key, {
            ipa: pronunciation?.ipa.find(Boolean) ?? '',
            definition: definition?.text,
            partOfSpeech: definition ? normalizePartOfSpeech(definition.partOfSpeech) : undefined,
            language: job.language,
            readAs,
            definitions: definitions?.length ? definitions : undefined,
          });
        })
        .finally(() => {
          pending.current.delete(job.key);
          changed.current.add(job.word);
          active.current--;
          flushSoon();
          pump();
        });
      timer.current = setTimeout(() => {
        timer.current = null;
        pump();
      }, STAGGER_MS);
    };
    if (missed.current) {
      missed.current = false;
      flushSoon();
    }
    pump();
  }, [enabled, visible, paragraphs, language, nativeLanguages, alsoKey, readAs, learnFrom]);

  return {
    version,
    batches: batches.current,
    isPending: (lang: string | undefined, word: string) => pending.current.has(preloadedIpaKey(lang, word)),
  };
}
