import { readFileSync } from 'node:fs';

// LYR-545: the saved-to-Drive cloud is an icon, under the cover in the list and on a cover corner in the grid
describe('cloud mark on a book', () => {
  const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');

  it('is an icon, not an emoji', () => {
    expect(screen).not.toContain('☁');
    expect(readFileSync('src/components/CloudMark.tsx', 'utf8')).toContain('name="cloud-done"');
  });

  it('sits under the cover, centered, for a book and for each version in the list', () => {
    expect(screen).toMatch(/<BookCover book={item} \/>\s*\{[^\n]*<CloudMark/);
    expect(screen).toMatch(/<BookCover book={v} width=\{36\} \/>\s*\{[^\n]*<CloudMark/);
    expect(screen).toContain("coverColumn: { alignItems: 'center'");
  });

  it('sits in the corner of the cover in the grid, away from the flag', () => {
    expect(screen).toContain('<CloudMark style={styles.tileCloud} />');
    expect(screen).toMatch(/tileCloud: \{ position: 'absolute', top: 6, left: 6/);
  });
});
