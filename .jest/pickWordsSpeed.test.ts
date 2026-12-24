import { vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createWordPicks } from '../src/utils/wordPicks';
import { keptLookups, type WordLookups } from '../src/utils/lineLookups';
import { noteRowLookups, rowLookupsVersion, type RowLookups } from '../src/utils/books/readRows';
import type { ParagraphPair } from '../src/utils/books/align';
import { findCaseTwin, findSavedWord, savedWordFinder } from '../src/utils/wordForms';
import type { WordContext, WordEntry } from '../src/types';

const read = (path: string) => readFileSync(`src/${path}`, 'utf8');

// LYR-330: a tap in pick mode drew all of Learn, or every word of the book's page, again
describe('picked words light up by themselves', () => {
  it('a pick calls only the places its word is at', () => {
    const picks = createWordPicks<string>();
    const [haus1, haus2, baum, count] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
    picks.onWord('haus', 0, haus1);
    picks.onWord('haus', 7, haus2);
    const offBaum = picks.onWord('baum', 0, baum);
    picks.onPicks(count);
    picks.start();
    picks.toggle('Haus', 'Haus on line 0');
    expect([haus1, haus2, baum, count].map((f) => f.mock.calls.length)).toEqual([1, 1, 0, 1]);
    expect([picks.isLit('haus', 7, 3), picks.isLit('baum', 0, 2), picks.size(), picks.values()]).toEqual([true, false, 1, ['Haus on line 0']]);
    // A drag across a picked word leaves it picked; a tap lets it go
    picks.add('haus', 'again');
    expect(picks.values()).toEqual(['Haus on line 0']);
    picks.toggle('HAUS', '');
    expect([picks.isLit('haus', 0, 0), picks.size()]).toEqual([false, 0]);
    offBaum();
    picks.toggle('baum', '');
    expect(baum).not.toHaveBeenCalled();
    picks.stop();
    expect([picks.isActive(), picks.size()]).toEqual([false, 0]);
  });

  it('a drag lights its tokens and calls only its line, once per change', () => {
    const picks = createWordPicks<string>();
    const [line0, line1] = [vi.fn(), vi.fn()];
    picks.onWord('a', 0, line0);
    picks.onWord('', 1, line1);
    picks.drag({ line: 1, from: 2, to: 4 });
    picks.drag({ line: 1, from: 2, to: 4 });
    expect([line0.mock.calls.length, line1.mock.calls.length]).toEqual([0, 1]);
    expect([1, 2, 4, 5].map((token) => picks.isLit('', 1, token))).toEqual([false, true, true, false]);
    picks.drag(null);
    expect(picks.isLit('', 1, 2)).toBe(false);
  });

  it('words being set stay lit until their lines show it, while others can be picked', () => {
    const picks = createWordPicks<string>();
    const haus = vi.fn();
    picks.onWord('haus', 0, haus);
    picks.start();
    picks.toggle('haus', 'h');
    haus.mockClear();
    picks.release();
    expect([picks.size(), picks.isLit('haus', 0, 0), haus.mock.calls.length]).toEqual([0, true, 0]);
    picks.toggle('baum', 'b');
    picks.settle();
    expect([picks.isLit('haus', 0, 0), picks.isLit('baum', 0, 0), haus.mock.calls.length]).toEqual([false, true, 1]);
  });

  it('neither screen keeps the picks in its state', () => {
    for (const screen of ['screens/LearnScreen.tsx', 'screens/ReadScreen.tsx']) {
      expect(read(screen)).not.toMatch(/setMarked\(|setDragRange/);
      expect(read(screen)).toContain('<PickWordsBar picks={picks}');
      expect(read(screen)).toContain('usePickedChange(picks, ');
    }
    // What the page draws with doesn't follow pick mode or the saved words
    const drawKey = read('screens/ReadScreen.tsx').match(/const drawKey = useMemo\([\s\S]*?\[([^\n]*)\],\n/)?.[1] ?? '';
    expect(drawKey).toContain('fontSize');
    expect(drawKey).not.toMatch(/markMode|lookups|\bctx\b/);
  });
});

const lookupsOf = (saved: Record<string, object>): WordLookups => ({
  saved: (w) => saved[w], entry: (w) => saved[w], ignored: () => false, listed: () => false, gap: () => undefined, compound: () => null, splits: () => [],
});

describe('a change to the words draws only the rows with them', () => {
  it('a row changes when a word it asked about gets another answer', () => {
    const rows = new WeakMap<ParagraphPair, RowLookups>();
    const [one, two]: ParagraphPair[] = [{ a: [0], b: [], lines: false }, { a: [1], b: [], lines: false }];
    const before = lookupsOf({ haus: { id: 1 } });
    noteRowLookups(rows, one, before, new Map()).saved('haus');
    noteRowLookups(rows, two, before, new Map()).saved('baum');
    expect([rowLookupsVersion(rows, one, before), rowLookupsVersion(rows, two, before)]).toEqual([0, 0]);
    const after = lookupsOf({ haus: { id: 1 } });
    expect([rowLookupsVersion(rows, one, after), rowLookupsVersion(rows, two, after)]).toEqual([1, 0]);
    // Asked again, or drawn again, it stays the same
    expect(rowLookupsVersion(rows, one, after)).toBe(1);
    noteRowLookups(rows, one, after, new Map()).saved('haus');
    expect(rowLookupsVersion(rows, one, after)).toBe(1);
  });

  it('kept lookups ask once per word, nothing found included', () => {
    const saved = vi.fn((w: string) => (w === 'haus' ? { id: 1 } : undefined));
    const kept = keptLookups({ ...lookupsOf({}), saved });
    for (let i = 0; i < 3; i++) expect([kept.saved('haus'), kept.saved('baum')]).toEqual([{ id: 1 }, undefined]);
    expect(saved).toHaveBeenCalledTimes(2);
  });
});

describe('savedWordFinder finds what findSavedWord and findCaseTwin do', () => {
  const entry = (id: string, word: string, language: string, more: Partial<WordEntry> = {}): WordEntry =>
    ({ id, word, language, pronunciation: '', contexts: [], lastLookedUp: 0, ...more });
  const meaning = (definition: string): WordContext[] => [{ context: 'x', definition }];
  const words = [
    entry('1', 'leben', 'German', { contexts: meaning('to live'), forms: ['lebt', 'Lebend'] }),
    entry('2', 'Leben', 'de', { contexts: meaning('life') }),
    entry('3', 'Er', 'German', { contexts: meaning('he') }),
    entry('4', 'Muss', 'German'),
    entry('5', 'vorkommen', 'German', { forms: ['komm … vor', 'Kommt vor'] }),
    entry('6', 'komm vor', 'German'),
    entry('7', 'vouloir', 'French', { forms: ['veux', 'Voulez'] }),
    entry('8', 'Veux', 'fr'),
    entry('9', 'RER', 'French'),
    entry('10', 'lebt', 'German'),
    entry('11', 'er', 'French', { contexts: meaning('he') }),
    entry('12', 'LEBEN', 'German', { contexts: meaning('Life') }),
  ];
  const asked = [...new Set(words.flatMap((w) => [w.word, ...(w.forms ?? [])]).flatMap((w) => [w, w.toLowerCase(), w.toUpperCase(), w[0].toUpperCase() + w.slice(1)])), 'nichts', ''];
  it.each(['German', 'de', 'French', 'fr', 'Spanish'])('in %s', (language) => {
    const finder = savedWordFinder(words, language);
    for (const word of asked) {
      expect([word, finder.find(word)?.id]).toEqual([word, findSavedWord(words, word, language)?.id]);
      for (const definition of ['he', 'life', 'to live', 'other']) {
        expect([word, finder.twin(word, meaning(definition))?.id]).toEqual([word, findCaseTwin(words, word, language, meaning(definition))?.id]);
      }
    }
  });
});
