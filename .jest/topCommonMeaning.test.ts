import { readFileSync } from 'node:fs';

const screen = readFileSync('src/screens/WordsScreen.tsx', 'utf8');
const row = screen.slice(screen.indexOf('const CommonRow = '), screen.indexOf("/** Opens a word's Word Details"));
const style = (name: string) => screen.match(new RegExp(`\\n  ${name}: \\{([^\\n]*)\\},`))?.[1] ?? '';

describe('Words > Top > Common shows word, IPA and meaning in three columns (LYR-642)', () => {
  it('draws the three side by side, in that order, on every row', () => {
    expect(row).toMatch(/styles\.commonColumns[\s\S]*styles\.commonWord,[\s\S]*styles\.commonIpa[\s\S]*styles\.commonMeaning/);
    // A missing IPA or meaning keeps its column
    expect(row).not.toMatch(/\{!!(ipa|meaning) &&/);
    expect(style('commonColumns')).toContain("flexDirection: 'row'");
    expect(style('commonColumns')).not.toContain('flexWrap');
  });

  it("sizes each column from the row's width alone, so rows line up", () => {
    for (const name of ['commonWord', 'commonIpa', 'commonMeaning']) {
      expect(style(name)).toContain('flexBasis: 0');
      expect(style(name)).toContain('minWidth: 0');
    }
  });

  it('wraps what does not fit instead of cutting it', () => {
    expect(row).not.toContain('numberOfLines');
  });
});
