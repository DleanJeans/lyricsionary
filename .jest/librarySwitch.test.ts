import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-493: switching between lists built each from scratch and lost its place. LYR-494: four Library routes

const read = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf8');
const header = read('components/LibraryHeader.tsx');
const books = read('screens/BooksScreen.tsx');
const snippets = read('components/SnippetsTab.tsx');

describe('switching between the Library lists', () => {
  it('builds the other three out of sight a moment after one is shown', () => {
    expect(header).toContain('if (f.key !== filter) navigation.preload(f.route);');
    expect(header).toContain('}, 800);');
  });

  it('shares the measured width, ignoring a hidden 0', () => {
    expect(read('store/useLibrary.ts')).toContain('setWidth: (width) => width > 0 && set({ width }),');
    for (const screen of [books, read('screens/SnippetsScreen.tsx')]) expect(screen).toContain('useLibrary((s) => s.width)');
    expect(snippets).not.toContain('onLayout');
  });

  it('does not redraw the cards on a switch', () => {
    for (const source of [books, snippets, read('screens/LibraryScreen.tsx')]) expect(source).toContain('const list = useMemo(');
    expect(snippets).toContain('export default memo(SnippetsTab);');
  });

  it('draws the same header on all four, and keeps Back asking to quit', () => {
    for (const [screen, filter] of [['LibraryScreen', 'all'], ['SongsScreen', 'songs'], ['BooksScreen', 'books'], ['SnippetsScreen', 'snippets']]) {
      const source = read(`screens/${screen}.tsx`);
      expect(source).toMatch(new RegExp(`<LibraryHeader\\s+filter="${filter}"`));
      expect(source).toContain('useBackToQuit()');
    }
  });

  it('takes a pasted text only while Snippets is shown', () => {
    expect(snippets).toContain('!focused || open ||');
  });
});

describe('Library header', () => {
  // LYR-477: the title broke in two beside the buttons on a phone
  it('never shrinks the title, so the word stays whole', () => {
    expect(header).toMatch(/\n  title: \{[^}]*flexShrink: 0[^}]*\}/);
  });

  it('keeps the folder check as an icon on phones and by pulling Books down', () => {
    expect(books).toContain('{wide && <Text style={styles.checkText}>Check folder</Text>}');
    expect(books).toContain("canCheckFolder && Platform.OS !== 'web'");
    expect(books).toContain('onRefresh={pullToCheck}');
  });

  it('imports a book from Add, picking the file in the tap', () => {
    const add = read('components/AddMenu.tsx');
    expect(add.indexOf('const importing = pickBookFile();')).toBeGreaterThan(add.indexOf('const importBook = () => {'));
    expect(books).toContain('void startImport(picked);');
  });
});
