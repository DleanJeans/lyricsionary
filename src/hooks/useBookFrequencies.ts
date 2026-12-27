import { useEffect, useMemo, useReducer } from 'react';
import { bookCountsKey, ensureBookCounts, latestBookCounts } from '../services/bookCounts';
import { useBooks } from '../store/useBooks';
import { makeIgnoredWordChecker, useStore, type IgnoredWord } from '../store/useStore';
import type { WordFrequency } from '../utils/wordFrequency';

/**
 * The words of the books on this device ranked like the songs' (LYR-313): songCount is the chapters a word
 * is in, sentenceCount its sentences. Null while not asked for, or until they're first read or counted
 */
export function useBookFrequencies(enabled: boolean): WordFrequency[] | null {
  const key = useBooks((s) => (enabled ? bookCountsKey(s.books) : ''));
  const ignored = useStore((s) => s.ignoredWords);
  const [version, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!enabled) return;
    let shown = true;
    void ensureBookCounts().then(() => shown && refresh());
    return () => {
      shown = false;
    };
  }, [enabled, key]);
  const list = enabled ? latestBookCounts() : null;
  return useMemo(() => (list ? withoutIgnored(list, ignored) : null), [list, ignored, version]);
}

// The same list for every screen showing it, so what's worked out from it is kept
let shownList: { list: WordFrequency[]; ignored: IgnoredWord[]; result: WordFrequency[] } | null = null;

function withoutIgnored(list: WordFrequency[], ignored: IgnoredWord[]): WordFrequency[] {
  if (shownList?.list !== list || shownList.ignored !== ignored) {
    const isIgnored = makeIgnoredWordChecker(ignored);
    shownList = { list, ignored, result: list.filter((w) => !isIgnored(w.word, w.language)) };
  }
  return shownList.result;
}
