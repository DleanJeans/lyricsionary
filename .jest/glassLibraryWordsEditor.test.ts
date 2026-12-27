import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLASS_SOURCE_HEIGHT, glassSourceBottom } from '../src/utils/glassHeader';

const source = (file: string) => readFileSync(`src/${file}`, 'utf8');

describe('Liquid Glass in the Library, Words and the Word Editor (LYR-566)', () => {
  it('is on phones only, in glass or in Android’s solid bars', () => {
    expect(source('hooks/useHidingRows.ts')).toContain('OVER_TEXT_BARS && !wide ? headerTop(');
    expect(source('screens/WordsScreen.tsx')).toContain("useGlassHeader('words', { on: !isWide");
    expect(source('screens/WordLookupScreen.tsx')).toContain('const sourceGlass = !!OVER_TEXT_BARS && !isWide && !embedded;');
    for (const file of ['hooks/useHidingRows.ts', 'components/GlassSourceBar.tsx', 'components/LibraryHeader.tsx']) {
      expect(source(file)).not.toContain('expo-glass-effect');
    }
  });

  it('keeps the Library filters in the glass, and each screen its own buttons there', () => {
    const header = source('components/LibraryHeader.tsx');
    expect(header).toContain('options={GLASS_FILTERS}');
    expect(header).toContain('<AddMenu glass />');
    expect(source('screens/SongsScreen.tsx')).toContain("glassActions={[{ key: 'languages'");
    expect(source('screens/BooksScreen.tsx')).toContain("{ key: 'view'");
    for (const screen of ['Library', 'Songs', 'Books', 'Snippets']) {
      expect(source(`screens/${screen}Screen.tsx`)).toMatch(/<LibraryHeader\s+filter="\w+"\s+hiding=\{hiding\}/);
    }
  });

  // Glass once drawn at opacity 0 stays gone
  it('moves the leaving list’s glass away instead of fading it', () => {
    expect(source('components/LibraryHeader.tsx')).toContain('leaving && styles.away');
  });

  it('runs every list of Words behind the header', () => {
    const words = source('screens/WordsScreen.tsx');
    expect(words).not.toMatch(/<FlatList\s/);
    expect(words.match(/<GlassList\s/g)).toHaveLength(4);
    for (const pane of ['view="saved"', 'view={topPane}', 'view="unsaved"']) expect(words).toContain(`<GlassPane glass={glass} ${pane}`);
  });

  it('keeps the Word Editor tabs at the bottom, over the page too, with room for the last line', () => {
    const editor = source('screens/WordLookupScreen.tsx');
    expect(glassSourceBottom(34)).toBe(28);
    expect(glassSourceBottom(0)).toBe(12);
    expect(GLASS_SOURCE_HEIGHT).toBe(48);
    expect(editor).toContain('bar={sourceGlass && (');
    expect(editor).toContain('{!sheetUp && !sourceGlass && (');
    expect(editor.match(/paddingBottom(: |=\{)detailsEnd/g)).toHaveLength(3);
    // Neither tab is lit until its page is open
    expect(editor).toContain('open={sheetUp ? (lookupSource as WordSource) : null}');
  });
});
