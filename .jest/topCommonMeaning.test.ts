import { readFileSync } from 'node:fs';

const screen = readFileSync('src/screens/WordsScreen.tsx', 'utf8');
const row = screen.slice(screen.indexOf('const CommonRow = '), screen.indexOf("/** Opens a word's Word Details"));
const style = (name: string) => screen.match(new RegExp(`\\n  ${name}: \\{([^\\n]*)\\},`))?.[1] ?? '';

describe('Words > Top > Common shows the meaning on the right of the word (LYR-551)', () => {
  it('draws the meaning beside the word and IPA, not under them', () => {
    expect(row).toMatch(/styles\.commonColumns[\s\S]*styles\.commonWordSide[\s\S]*formatIpa[\s\S]*<\/View>\s*\{!!meaning && <Text style=\{styles\.commonMeaning\}>/);
    expect(style('commonColumns')).toContain("flexDirection: 'row'");
    expect(style('commonMeaning')).toContain('flex: 1');
  });

  it('puts the IPA beside the word and the meaning right after it (LYR-567)', () => {
    expect(style('commonWordSide')).toContain("flexDirection: 'row'");
    expect(style('commonWordSide')).not.toContain('minWidth');
  });

  it('wraps the meaning in full, and drops it under only when a long word leaves no room', () => {
    expect(row).not.toContain('numberOfLines');
    expect(style('commonColumns')).toContain("flexWrap: 'wrap'");
    expect(style('commonMeaning')).toMatch(/minWidth: \d+/);
  });
});
