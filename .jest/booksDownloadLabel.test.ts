import { readFileSync } from 'node:fs';

// LYR-645: the Download label on a grid cover keeps the same space on every side, also when it takes two lines
describe('download label on a grid cover', () => {
  const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');

  it('is padded all round, with its text centered', () => {
    const box = screen.match(/tileDownload: \{[^}]*\}/)![0];
    expect(box).toContain('padding: 10');
    expect(box).not.toContain('paddingHorizontal');
    expect(screen).toContain('style={[styles.downloadText, styles.tileDownloadText]}');
    // The size moves to the second line whole, never "170" above "KB"
    expect(screen).toContain("formatBytes(book.textBytes).replace(' ', '\\u00a0')");
  });
});
