import { readFileSync } from 'node:fs';
import { EpubError } from '../src/utils/books/epub';
import { driveNotice, fileError, noNewBooksNotice, pickedFileLine, reimportNotice } from '../src/utils/books/notices';

// LYR-329: the results shown above the Books list, as cards that don't name the picked file

describe('Books notices', () => {
  it('says a reimported book is already up to date, with no file name', () => {
    expect(reimportNotice('Pourquoi nous sommes essentiellement bons')).toEqual({
      title: 'Already up to date',
      text: 'Nothing changed in Pourquoi nous sommes essentiellement bons.',
    });
  });

  it('keeps the punctuation a title ends with', () => {
    expect(reimportNotice('Quo vadis?').text).toBe('Nothing changed in Quo vadis?');
  });

  it('says how many chapters a rebuilt book has', () => {
    expect(reimportNotice('Momo', 12)).toEqual({ title: 'Book updated', text: 'Momo was rebuilt from its EPUB, with 12 chapters.' });
    expect(reimportNotice('Momo', 1).text).toContain('with 1 chapter.');
  });

  it('gives the reason a file could not be used', () => {
    expect(fileError(new EpubError('This file is not an EPUB', 'not-epub'))).toEqual({ title: "Couldn't use this file", text: 'This file is not an EPUB.' });
    expect(fileError('odd').text).toBe('odd.');
    expect(driveNotice("The book couldn't download: offline").text).toBe("The book couldn't download: offline.");
    expect(noNewBooksNotice('Livres').text).toBe('Nothing new in Livres.');
  });

  it('puts each kind of card away with its ×', () => {
    const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');
    expect(screen).toContain('{...error} onDismiss={() => setError(null)}');
    expect(screen).toContain('onDismiss={() => useDriveBooks.setState({ error: null })}');
    expect(screen).toContain('{...notice} onDismiss={() => setNotice(null)}');
    expect(readFileSync('src/components/NoticeCard.tsx', 'utf8')).toContain('icon="close" label="Dismiss"');
  });

  it('shows a picked file by its name and size, and by its size alone when Android gives only an ID', () => {
    expect(pickedFileLine('Momo.epub', '500 KB')).toBe('Momo.epub · 500 KB');
    expect(pickedFileLine('msf:1000157721', '500 KB')).toBe('500 KB');
    expect(readFileSync('src/screens/BooksScreen.tsx', 'utf8')).toContain('pickedFileLine(pending.fileName,');
  });

  it('never puts the picked file name in a message on the Books screen', () => {
    const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');
    // Android's name for a picked file is a document ID; only the import dialog reads it, through pickedFileLine
    expect(screen.match(/file\.name\b/g)).toHaveLength(1);
  });
});
