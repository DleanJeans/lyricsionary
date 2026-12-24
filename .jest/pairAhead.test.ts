import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookChapter } from '../src/types';
import { alignParagraphs, pairAhead, pairedRows } from '../src/utils/books/align';

const chapter = (tag: string): BookChapter => ({
  title: tag,
  paragraphs: Array.from({ length: 40 }, (_, p) => [`${tag} ${'word '.repeat(1 + (p % 7) * 5)}.`]),
});

describe('pairedRows (LYR-308)', () => {
  const a = chapter('a').paragraphs;
  const b = chapter('b').paragraphs.slice(1);

  it('gives the same rows as alignParagraphs, worked out once per pair of chapters', () => {
    const rows = pairedRows(a, b, 0.9);
    expect(rows).toEqual(alignParagraphs(a, b, 0.9));
    expect(pairedRows(a, b, 0.9)).toBe(rows);
  });

  it('works them out again for another ratio or a reloaded text', () => {
    const rows = pairedRows(a, b, 1);
    expect(pairedRows(a, b, 1.2)).not.toBe(rows);
    expect(pairedRows([...a], b, 1)).not.toBe(rows);
  });
});

describe('pairAhead', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const book = () => [chapter('one'), chapter('two'), chapter('three')];
  // A chapter's paragraphs are mapped only when its rows are worked out, not when the kept ones are used
  const reads = (c: BookChapter) => {
    const spy = vi.spyOn(c.paragraphs, 'map');
    return () => spy.mock.calls.length;
  };

  it('pairs the next chapter and then the previous one, so turning to them measures nothing', () => {
    const a = book();
    const b = book();
    const next = reads(a[2]);
    const previous = reads(a[0]);
    pairAhead(a, b, [0, 1, 2], 1, 1);
    expect(next() + previous()).toBe(0);
    vi.advanceTimersByTime(500);
    expect([next(), previous()]).toEqual([1, 0]);
    vi.advanceTimersByTime(500);
    expect([next(), previous()]).toEqual([1, 1]);
    pairedRows(a[2].paragraphs, b[2].paragraphs, 1);
    pairedRows(a[0].paragraphs, b[0].paragraphs, 1);
    expect([next(), previous()]).toEqual([1, 1]);
  });

  it('skips a chapter with no pair, and stops when the chapter changes', () => {
    const a = book();
    const next = reads(a[2]);
    const previous = reads(a[0]);
    const stop = pairAhead(a, book(), [null, 1, 2], 1, 1);
    stop();
    vi.advanceTimersByTime(2000);
    expect(next() + previous()).toBe(0);
    pairAhead(a, book(), [null, 1, null], 1, 1);
    vi.advanceTimersByTime(2000);
    expect(next() + previous()).toBe(0);
  });
});
