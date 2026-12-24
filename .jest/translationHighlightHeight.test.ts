export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const source = readFileSync(join(__dirname, '../src/components/SelectableTranslation.tsx'), 'utf8');

describe('SelectableTranslation highlight height', () => {
  it('draws a part-of-word highlight as a padded box, like a whole word, not an inline text background', () => {
    expect(source).toMatch(/partBox: \{[^}]*paddingVertical: 1/);
    expect(source).toContain('partWordRect(');
    expect(source).not.toContain('partSelected');
  });

  it('does not stack the word padding on the part box', () => {
    expect(source).toMatch(/wordPart: \{\s*paddingVertical: 0/);
    expect(source).toContain('covered && !whole && styles.wordPart');
  });

  it('gives every word the same fixed line height so neighboring highlights match (two words selected)', () => {
    expect(source).toMatch(/lineHeight: baseStyle\.lineHeight \?\? Math\.round/);
    expect(source).toContain('includeFontPadding: false');
    expect(source).toMatch(/container: \{[^}]*alignItems: 'stretch'/);
  });

  it('draws neighboring highlighted words as one solid box', () => {
    expect(source).toContain('solidRunBoxes(');
    expect(source).not.toContain('wordSelectedStart');
  });
});
