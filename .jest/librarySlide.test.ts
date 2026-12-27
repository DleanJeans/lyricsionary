import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { librarySeeThrough, librarySlideBetween, libraryPlace } from '../src/utils/librarySlide';
import { tabSlideRange } from '../src/utils/tabSlide';

const read = (file: string) => readFileSync(join(__dirname, '../src', file), 'utf8');
const songs = { key: 's', name: 'Songs' };
const books = { key: 'b', name: 'Books' };
const learn = { key: 'l', name: 'Learn' };

// LYR-549: the Library's lists slide left and right
describe('switching Library lists', () => {
  const slide = librarySlideBetween(songs, books)!;

  it('slides only between two Library lists', () => {
    expect(slide).toEqual({ from: 'Songs', to: 'Books', fromKey: 's', toKey: 'b' });
    expect(librarySlideBetween(learn, books)).toBeNull();
    expect(librarySlideBetween(books, learn)).toBeNull();
    expect(librarySlideBetween(books, books)).toBeNull();
  });

  it('brings the picked list in from the side its pill is on', () => {
    expect(tabSlideRange(libraryPlace('Songs'), libraryPlace('Books'), libraryPlace('Books'), 300)).toEqual([300, 0]);
    expect(tabSlideRange(libraryPlace('Books'), libraryPlace('Library'), libraryPlace('Books'), 300)).toEqual([0, 300]);
  });

  it('keeps the list left opaque behind, except on Android', () => {
    expect(librarySeeThrough(slide, 'Books', 'web')).toBe(true);
    expect(librarySeeThrough(slide, 'Songs', 'web')).toBe(false);
    expect(librarySeeThrough(slide, 'Songs', 'android')).toBe(true);
    expect(librarySeeThrough(slide, 'Learn', 'android')).toBe(false);
    expect(librarySeeThrough(null, 'Books', 'web')).toBe(false);
  });

  it('slides the part under the header on all four', () => {
    for (const [screen, route] of [['LibraryScreen', 'Library'], ['SongsScreen', 'Songs'], ['BooksScreen', 'Books'], ['SnippetsScreen', 'Snippets']]) {
      const source = read(`screens/${screen}.tsx`);
      expect(source).toContain(`<LibraryBody filter="${route === 'Library' ? 'all' : route.toLowerCase()}"`);
      expect(source).toContain(`useLibrarySeeThrough('${route}')`);
      expect(source).toContain('<ScreenWrapper seeThrough={seeThrough}>');
    }
    // LibraryBody slides what it holds (LYR-553)
    expect(read('components/LibraryBody.tsx')).toContain('<LibrarySlideBody route={route}>');
  });
});
