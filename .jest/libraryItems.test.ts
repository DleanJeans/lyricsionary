import type { Book, Snippet, Song } from '../src/types';
import { libraryItems, matchesItem } from '../src/utils/libraryItems';

// LYR-494: the Library's All list

const songs = [
  { id: 's1', songName: 'Papaoutai', artistName: 'Stromae', createdAt: 1, lastOpenedAt: 50 },
  { id: 's2', songName: 'Old', createdAt: 2, archivedAt: 3 },
] as Song[];
const books = [
  { id: 'b1', title: 'Le Petit Prince', author: 'Saint-Exupéry', languages: ['French'], importedAt: 10, versionGroup: 'g' },
  { id: 'b2', title: 'The Little Prince', author: 'Saint-Exupéry', languages: ['English'], importedAt: 20, lastOpenedAt: 40, versionGroup: 'g' },
] as Book[];
const snippets = [
  { id: 'n1', text: 'trop bien ce clip', language: 'French', sourceName: '@sonnenfan', createdAt: 30 },
  { id: 'n2', text: 'bonne nuit', language: 'French', createdAt: 5 },
] as Snippet[];

describe('libraryItems', () => {
  const items = libraryItems(songs, books, snippets, [{ kind: 'snippet', id: 'n2', at: 60 }]);

  it('lists songs, books and snippets newest first, without archived songs', () => {
    expect(items.map((i) => i.id)).toEqual(['n2', 's1', 'b2', 'n1']);
  });

  it('gives a snippet with no source no byline, so its card says Snippet once', () => {
    expect(items.find((i) => i.id === 'n2')!.by).toBe('');
    expect(items.find((i) => i.id === 'n1')!.by).toBe('@sonnenfan');
  });

  it('shows linked versions as one entry, with every flag and each author once', () => {
    const book = items.find((i) => i.kind === 'book')!;
    expect(book).toMatchObject({ flags: ['English', 'French'], by: 'Saint-Exupéry' });
  });

  it('searches titles, artists, authors and snippet text', () => {
    const found = (q: string) => items.filter((i) => matchesItem(i, q)).map((i) => i.id);
    expect(found('stromae')).toEqual(['s1']);
    expect(found('petit')).toEqual(['b2']);
    expect(found('clip')).toEqual(['n1']);
    expect(found('sonnenfan')).toEqual(['n1']);
  });
});
