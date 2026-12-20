import { readFileSync } from 'fs';

// Every screen with a search box overrides the browser's Ctrl+F / Cmd+F (Learn has its own findShortcutAction)
describe('Ctrl+F on screens with search', () => {
  it.each(['SongsScreen', 'WordsScreen'])('%s uses useFindShortcut', (name) => {
    const src = readFileSync(`src/screens/${name}.tsx`, 'utf8');
    expect(src).toContain('useFindShortcut(');
    expect(src).toContain('ref={searchInputRef}');
  });
  it('hook prevents the browser find and checks focus', () => {
    const src = readFileSync('src/hooks/useFindShortcut.ts', 'utf8');
    expect(src).toContain('e.preventDefault()');
    expect(src).toContain('isFindShortcut');
    expect(src).toContain("'Escape'");
  });
});
