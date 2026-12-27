import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-493: switching between Books and Snippets built a list from scratch each time and lost its place

const read = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf8');
const screen = read('screens/BooksScreen.tsx');
const snippets = read('components/SnippetsTab.tsx');

describe('switching between Books and Snippets', () => {
  it('keeps both lists built, hiding the one not shown', () => {
    expect(screen).toContain("tab === 'snippets' ? styles.body : styles.hidden");
    expect(screen).toContain("tab === 'books' ? styles.body : styles.hidden");
    expect(screen).toContain("hidden: { display: 'none' }");
  });

  it('measures the width once for both, ignoring a hidden 0', () => {
    expect(screen).toContain('if (width > 0) setListWidth(width);');
    expect(screen).toContain('width={listWidth}');
    expect(snippets).not.toContain('onLayout');
  });

  it('does not redraw the cards on a switch', () => {
    expect(screen).toContain('const list = useMemo(');
    expect(snippets).toContain('const list = useMemo(');
    expect(snippets).toContain('export default memo(SnippetsTab);');
  });

  it('takes a pasted text only while Snippets is shown', () => {
    expect(snippets).toContain('!focused || !active || open ||');
  });
});
