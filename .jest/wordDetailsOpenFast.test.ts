import { FIRST_CARDS, MORE_CARDS, lookupKeyOf, moreCards } from '../src/utils/lookupOpen';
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
    expect(src).toContain('const detailsDrawn = embedded || drawnKey === lookupKey || anchorRef.current?.key === lookupKey;');
    expect(src).toMatch(/const detailsLoading = \(\s*<View style=\{styles\.detailsLoading\}[^>]*>\s*<ActivityIndicator/);
    // On whichever of its three tabs it opens (LYR-332)
    expect(src.match(/\{!detailsDrawn \? detailsLoading : \(/g)).toHaveLength(3);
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

describe('the browser is not pulled up by scrolling the details', () => {
  it('only the tabs open it, not a scroll past the bottom', () => {
    const src = require('fs').readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(src).not.toMatch(/onScrollEndDrag/);
    expect(src).not.toMatch(/pullsBrowserUp/);
    expect(src).toContain('onExpandedChange={setSheetUp}');
  });
});
