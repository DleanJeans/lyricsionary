import { useEffect, useMemo, useReducer } from 'react';
import { bookCountsKey, ensureBookCounts, latestBookCounts } from '../services/bookCounts';
import { useBooks } from '../store/useBooks';
import { makeIgnoredWordChecker, useStore } from '../store/useStore';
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
  return useMemo(() => {
    if (!list) return null;
    const isIgnored = makeIgnoredWordChecker(ignored);
    return list.filter((w) => !isIgnored(w.word, w.language));
  }, [list, ignored, version]);
}
