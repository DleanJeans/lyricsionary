import { FIRST_CARDS, MORE_CARDS, lookupKeyOf, moreCards, pullsBrowserUp } from '../src/utils/lookupOpen';
import { savedWordTexts, searchSavedWords } from '../src/utils/savedWordSearch';

declare const require: (id: string) => any;
const { readFileSync } = require('fs');

// Opening a word from Words on a phone took 5 to 10 seconds with no sign of it, longer with the search on;
// from Unsaved its first scroll also brought Wiktionary up
describe('Word Details opens at once from Words', () => {
  it('a new word, or the same word from another line, is a new look-up', () => {
    const a = lookupKeyOf({ word: 'que', originalLanguages: ['Portuguese'], source: 'Words' });
    expect(lookupKeyOf({ word: 'que', originalLanguages: ['Portuguese'], source: 'Words' })).toBe(a);
    expect(lookupKeyOf({ word: 'quem', source: 'Words' })).not.toBe(a);
    expect(lookupKeyOf({ word: 'que', source: 'Words', songId: 's1', lyricsLine: 'O que é' })).not.toBe(a);
    expect(lookupKeyOf(undefined)).toBe('');
  });

  it('draws the details a frame after the header, with a spinner meanwhile (not in the web panel)', () => {
    const src: string = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(src).toContain('const detailsDrawn = embedded || drawnKey === lookupKey;');
    expect(src).toMatch(/\{!detailsDrawn \? \(\s*<View style=\{styles\.detailsLoading\}[^>]*>\s*<ActivityIndicator/);
    // The browser sheet starts down for each new word
    expect(src).toMatch(/useEffect\(\(\) => \{\s*setSheetUp\(false\);\s*\}, \[lookupKey\]\);/);
  });

  it("Words doesn't draw itself again when a word is opened from it (useIsFocused did)", () => {
    const src: string = readFileSync('src/screens/WordsScreen.tsx', 'utf8');
    expect(src).not.toMatch(/useIsFocused/);
    expect(src).toContain("navigation.addListener('blur'");
    // The Saved list's search is kept between draws
    expect(src).toMatch(/const searchedWords = React\.useMemo\(\(\) => searchSavedWords\(/);
  });
});

describe('pulling the browser up from the bottom of the details', () => {
  const page = { viewportHeight: 600, contentHeight: 900 };
  it('a scroll that reaches the bottom stops there', () => {
    expect(pullsBrowserUp({ ...page, startY: 0, endY: 300 })).toBe(false);
    expect(pullsBrowserUp({ ...page, startY: 150, endY: 300 })).toBe(false);
  });
  it('pulling on once at the bottom brings it up', () => {
    expect(pullsBrowserUp({ ...page, startY: 300, endY: 300 })).toBe(true);
    expect(pullsBrowserUp({ ...page, startY: 295, endY: 300 })).toBe(true);
  });
  it('scrolling back up from the bottom does not', () => {
    expect(pullsBrowserUp({ ...page, startY: 300, endY: 120 })).toBe(false);
  });
  it('a page that fits on screen is at its bottom from the start', () => {
    expect(pullsBrowserUp({ viewportHeight: 600, contentHeight: 500, startY: 0, endY: 0 })).toBe(true);
  });
});

describe("a common word's unsaved sentences", () => {
  it('draw a few at first, then a few more each frame until all are', () => {
    expect(moreCards(FIRST_CARDS, 100)).toBe(FIRST_CARDS + MORE_CARDS);
    expect(moreCards(0, 100)).toBe(FIRST_CARDS + MORE_CARDS);
    expect(moreCards(95, 100)).toBe(100);
    expect(moreCards(3, 4)).toBe(4);
  });
});

describe('Words › Saved search', () => {
  const words: any[] = [
    { id: '1', word: 'coração', language: 'Portuguese', contexts: [{ definition: 'heart' }] },
    { id: '2', word: 'cor', language: 'Portuguese', forms: ['cores'], contexts: [] },
    { id: '3', word: 'Herz', language: 'German', note: 'coração em alemão', contexts: [{ definition: 'heart' }] },
  ];
  it('no query keeps the same list', () => {
    expect(searchSavedWords(words, '  ')).toBe(words);
  });
  it('finds a word, a form, a meaning or a note, ignoring accents, the word itself first', () => {
    expect(searchSavedWords(words, 'cor').map((w) => w.id)).toEqual(['2', '1', '3']);
    expect(searchSavedWords(words, 'coracao').map((w) => w.id)).toEqual(['1', '3']);
    expect(searchSavedWords(words, 'heart').map((w) => w.id)).toEqual(['1', '3']);
    expect(searchSavedWords(words, 'cores').map((w) => w.id)).toEqual(['2']);
  });
  it('searches the same texts as before', () => {
    expect(savedWordTexts({ word: 'a', language: 'L', pronunciation: 'p', note: 'n', forms: ['f'], definitions: [{ text: 'd' }], contexts: [{ definition: 'c' }] } as any)).toEqual(['a', 'L', 'p', 'n', 'f', 'd', 'c']);
  });
});
