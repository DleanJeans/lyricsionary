import { readFileSync } from 'fs';
import { join } from 'path';

const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('Book mode word tap (LYR-213)', () => {
  it('Word Details goes back to the reader, not Learn, for a word tapped in a book', () => {
    const lookup = src('screens/WordLookupScreen.tsx');
    const backs = lookup.match(/source === 'Learn' && bookId\) \{\s*navigation\.navigate\('Read', \{ bookId \}\)/g) ?? [];
    // hardware back, after saving, and the Cancel button
    expect(backs).toHaveLength(3);
  });

  it('the narrow reader shows the word sheet and only opens Word Details from its Look up button', () => {
    const read = src('screens/ReadScreen.tsx');
    expect(read).toContain('<WordSheet');
    expect(read).toContain('if (!isWide) {');
    expect(src('components/NewWordCard.tsx')).toContain('...book,');
    expect(src('components/WordCard.tsx')).toContain('...book,');
  });
});
