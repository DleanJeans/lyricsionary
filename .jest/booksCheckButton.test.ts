import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(join(__dirname, '../src/screens/BooksScreen.tsx'), 'utf8');

describe('Check folder button on phones', () => {
  it('does not put the text button padding inside the icon square, which clips the icon', () => {
    expect(source).toContain('style={wide ? styles.checkButton : styles.viewToggle}');
    expect(source).not.toContain('styles.checkButton, ');
    const square = source.match(/ {2}viewToggle: \{[^}]*\}/)![0];
    expect(square).not.toContain('padding');
  });
});
