import type { WordEntry } from '../src/types';
import { lineWordsOf } from '../src/utils/lineWords';
import { linkForms } from '../src/utils/wordForms';

declare const require: (id: string) => any;
const { readFileSync } = require('fs');

const word = (id: string, more: Partial<WordEntry> = {}): WordEntry => ({
  id, word: `wort${id}`, language: 'German', pronunciation: '', contexts: [], lastLookedUp: 0, ...more,
});

// LYR-398: removing a base form drew every sentence card of Word Details again, about 5 seconds on a phone
describe('the words lyric lines are drawn with', () => {
  it('stay the same list when only a base form is set or removed', () => {
    const words = [word('1'), word('2', { baseId: '1' }), word('3')];
    const before = lineWordsOf(words);
    const removed = linkForms(words, ['2'], undefined);
    expect(removed).not.toBe(words);
    expect(lineWordsOf(removed)).toBe(before);
    const set = linkForms(removed, ['2', '3'], '1');
    expect(lineWordsOf(set)).toBe(before);
    expect(lineWordsOf(set)).toBe(before);
  });

  it('are the new list when a word itself changes, is added or removed', () => {
    const words = [word('1'), word('2', { baseId: '1' })];
    lineWordsOf(words);
    const known = words.map((w) => (w.id === '2' ? { ...w, masteryLevel: 'Known' as const } : w));
    expect(lineWordsOf(known)).toBe(known);
    const both = linkForms(known, ['2'], undefined).map((w) => (w.id === '1' ? { ...w, note: 'new' } : w));
    expect(lineWordsOf(both)).toBe(both);
    const added = [...both, word('3')];
    expect(lineWordsOf(added)).toBe(added);
    expect(lineWordsOf(both)).toBe(both);
  });
});

describe('removing a base form does not wait for what is out of sight', () => {
  const src = (file: string): string => readFileSync(file, 'utf8');

  it('the sentence cards follow the words apart from their links', () => {
    expect(src('src/components/ContextLyricLine.tsx')).toContain('useStore((s) => lineWordsOf(s.words))');
    expect(src('src/components/UnsavedContextCards.tsx')).toContain('useStore((s) => lineWordsOf(s.words))');
  });

  it('a hidden tab is drawn after the open one', () => {
    expect(src('src/components/TabPane.tsx')).toContain('{shown ? children : later}');
    expect(src('src/screens/WordLookupScreen.tsx')).toContain("definitionSuggestions, tab !== 'meanings')");
  });

  it('Review only counts the extra words until they are asked', () => {
    expect(src('src/components/ReviewSession.tsx')).toContain('extraWordsPool().length');
  });
});
