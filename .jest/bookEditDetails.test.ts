import { readFileSync } from 'node:fs';
import { hasTitle, titleKey } from '../src/utils/books/adopt';

// LYR-552: a book's title, author and language are edited from its menu in Books
describe('editing a book from Books', () => {
  const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');
  const dialog = readFileSync('src/components/BookEditDialog.tsx', 'utf8');

  it('opens the edit dialog from the menu, and keeps it mounted while it fades out', () => {
    expect(screen).toContain('label="Edit details"');
    expect(screen).toContain('setEditing({ id: menuBook.id, open: true })');
    expect(screen).toContain('setEditing({ id: edited.id, open: false })');
  });

  it('changes the language too, and keeps the imported title', () => {
    expect(dialog).toContain('<LanguageSelect value={language}');
    expect(dialog).toContain('!book.fileTitle ? { fileTitle: book.title }');
  });

  it('still matches a renamed book by the title it was imported with', () => {
    const renamed = { title: 'My Momo', fileTitle: 'Momo' };
    expect(hasTitle(renamed, (key) => key === titleKey('momo'))).toBe(true);
    expect(hasTitle(renamed, (key) => key === titleKey('My Momo'))).toBe(true);
    expect(hasTitle(renamed, (key) => key === titleKey('Heidi'))).toBe(false);
    expect(hasTitle({ title: '' }, () => true)).toBe(false);
  });
});
