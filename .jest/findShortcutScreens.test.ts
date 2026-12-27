import { readFileSync } from 'fs';

// Every screen with a search box overrides the browser's Ctrl+F / Cmd+F
describe('Ctrl+F on screens with search', () => {
  it.each(['screens/WordsScreen', 'screens/LearnScreen', 'screens/ReadScreen', 'components/LibraryHeader'])('%s uses useFindShortcut', (name) => {
    const src = readFileSync(`src/${name}.tsx`, 'utf8');
    expect(src).toContain('useFindShortcut(');
    expect(src).toMatch(/[rR]ef=\{(searchInputRef|inputRef)\}/);
  });

  it.each(['LibraryScreen', 'SongsScreen', 'BooksScreen', 'SnippetsScreen'])('%s gives its search to the Library header', (name) => {
    expect(readFileSync(`src/screens/${name}.tsx`, 'utf8')).toMatch(/search=\{\{ open: showSearch/);
  });
  it('hook prevents the browser find and checks focus', () => {
    const src = readFileSync('src/hooks/useFindShortcut.ts', 'utf8');
    expect(src).toContain('e.preventDefault()');
    expect(src).toContain('findShortcutAction(');
    expect(src).toContain('isFocused()');
  });
});
