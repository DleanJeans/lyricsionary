import { readFileSync } from 'fs';

// Every screen with a search box overrides the browser's Ctrl+F / Cmd+F
describe('Ctrl+F on screens with search', () => {
  it.each(['SongsScreen', 'WordsScreen', 'LearnScreen', 'ReadScreen'])('%s uses useFindShortcut', (name) => {
    const src = readFileSync(`src/screens/${name}.tsx`, 'utf8');
    expect(src).toContain('useFindShortcut(');
    expect(src).toMatch(/[rR]ef=\{searchInputRef\}/);
  });
  it('hook prevents the browser find and checks focus', () => {
    const src = readFileSync('src/hooks/useFindShortcut.ts', 'utf8');
    expect(src).toContain('e.preventDefault()');
    expect(src).toContain('findShortcutAction(');
    expect(src).toContain('isFocused()');
  });
});
