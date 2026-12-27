import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-477: "Books" broke into "Boo / ks" beside Check folder, Import and the view button on a phone

const screen = readFileSync(join(__dirname, '../src/screens/BooksScreen.tsx'), 'utf8');

describe('Books header on a phone', () => {
  it('never shrinks the title, so the word stays whole', () => {
    expect(screen).toMatch(/\n  title: \{[^}]*flexShrink: 0 \}/);
  });

  it('keeps Check folder as its own button on wide screens only', () => {
    expect(screen).toContain('{wide && canCheckFolder && tab === \'books\' && (');
    expect(screen).toContain('const importMenu = !wide && canCheckFolder;');
  });

  it('offers the folder check in the Import menu and by pulling the list down', () => {
    expect(screen).toContain('onPress={importMenu ? () => setAdding(true) : startImport}');
    expect(screen).toContain('label="Import an EPUB file"');
    expect(screen).toContain('for new books`}');
    expect(screen).toContain("canCheckFolder && Platform.OS !== 'web'");
    expect(screen).toContain('onRefresh={pullToCheck}');
  });
});
