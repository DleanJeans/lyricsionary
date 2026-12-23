import { readFileSync } from 'node:fs';
import { mapKey, readRowSig, rowMayHave, setKey } from '../src/utils/books/readRows';
import type { ParagraphPair } from '../src/utils/books/align';

const paragraphs = [['Le chat dort.', 'Il rêve.'], ["L'homme marche."], ['Le chien aboie.']];
const row = (p: number): ParagraphPair => ({ a: [p], b: [], lines: false });
const none = { selected: null, dragRange: null, foundParagraph: null, loadingWords: new Set<string>() };

describe('the reader draws again only the rows a change touches (LYR-305)', () => {
  it('gives every row the same key when nothing of its own changed', () => {
    expect(readRowSig(row(0), paragraphs, none)).toBe('');
    expect(readRowSig(row(2), paragraphs, { ...none, dragRange: { paragraph: 0, sentence: 0, from: 0, to: 1 } })).toBe('');
  });

  it("changes the selected line's row, and every row that has the selected word", () => {
    const selected = { word: 'le', line: 0, occurrence: 1 };
    expect(readRowSig(row(0), paragraphs, { ...none, selected })).toContain('s0:1');
    // Another row with the same word marks it too, so it's drawn again
    expect(readRowSig(row(2), paragraphs, { ...none, selected })).toBe('wle');
    expect(readRowSig(row(1), paragraphs, { ...none, selected })).toBe('');
  });

  it("finds a word whatever its apostrophe", () => {
    expect(rowMayHave(row(1), paragraphs, 'l’homme')).toBe(true);
  });

  it('changes the rows of a drag, a search match and a word being looked up', () => {
    expect(readRowSig(row(1), paragraphs, { ...none, dragRange: { paragraph: 1, sentence: 0, from: 0, to: 1 } })).toBe('d0:0:1');
    expect(readRowSig(row(2), paragraphs, { ...none, foundParagraph: 2 })).toBe('f');
    expect(readRowSig(row(1), paragraphs, { ...none, loadingWords: new Set(['1000:1:homme']) })).toBe('l1000:1:homme');
    expect(readRowSig(row(0), paragraphs, { ...none, loadingWords: new Set(['1000:1:homme']) })).toBe('');
  });

  it('keys sets and maps by their contents', () => {
    expect(setKey(new Set(['b', 'a']))).toBe(setKey(new Set(['a', 'b'])));
    expect(mapKey(new Map([['1.0', [[0, 2]]]]))).toBe(mapKey(new Map([['1.0', [[0, 2]]]])));
    expect(mapKey(null)).toBe('');
  });

  it('is wired into the reader: stable renderItem, one extraData object, rows memoized, presses through refs', () => {
    const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    expect(source).not.toMatch(/renderItem=\{renderRow\}/);
    expect(source.match(/renderItem=\{renderRowItem\}/g)?.length).toBe(2);
    expect(source.match(/extraData=\{cellsKey\}/g)?.length).toBe(2);
    expect(source).toMatch(/const ReadRow = React\.memo\(/);
    expect(source).toMatch(/const renderRowItem = useCallback\([\s\S]*?\[\],\n  \);/);
    const rows = source.slice(source.indexOf('const paragraphDrag = '), source.indexOf('const onViewableItemsChanged = '));
    expect(rows).not.toMatch(/[^.]pressWord\(/);
    expect(rows).not.toMatch(/onPress=\{pageTap\}/);
    // Hooks come before the screen's early return
    expect(source.indexOf('const renderRowItem = useCallback(')).toBeLessThan(source.indexOf('  if (!book) {\n    return ('));
  });

  it('searches the whole book a moment after the typing', () => {
    const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    expect(source).toMatch(/const bookSearchText = useDeferredValue\(searchText\)/);
    expect(source).toMatch(/findInBook\(text\.chapters, bookSearchText\)/);
  });
});
