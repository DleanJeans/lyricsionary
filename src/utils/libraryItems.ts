import type { LastText } from '../store/useLastTexts';
import type { Book, Snippet, Song } from '../types';
import { libraryGroups } from './books/versions';
import { matchesSearch } from './search';
import { snippetSource } from './snippets/snippets';

/** A card of the Library's All list (LYR-494); a book's linked versions are one */
export type LibraryItem = { id: string; title: string; by: string; flags: string[]; at: number } & (
  | { kind: 'song'; song: Song }
  | { kind: 'book'; group: Book[] }
  | { kind: 'snippet' }
);

// A snippet with no source says only "Snippet", which its card's kind label already says
const snippetByline = (s: Snippet) => (s.sourceName || s.sourceKind ? snippetSource(s) : '');

const unique = (values: (string | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];

/** Songs (not archived), books and snippets, newest first: by when each was opened, else added */
export function libraryItems(songs: Song[], books: Book[], snippets: Snippet[], lastTexts: LastText[]): LibraryItem[] {
  // A snippet keeps no opened time of its own, only among the texts opened last
  const opened = new Map(lastTexts.filter((t) => t.kind === 'snippet').map((t) => [t.id, t.at]));
  const items: LibraryItem[] = [
    ...songs
      .filter((s) => !s.archivedAt)
      .map((song) => ({ kind: 'song' as const, id: song.id, song, title: song.songName, by: song.artistName ?? '', flags: song.originalLanguages ?? [], at: song.lastOpenedAt ?? song.createdAt })),
    ...libraryGroups(books).map((group) => ({
      kind: 'book' as const,
      id: group[0].id,
      group,
      title: group[0].title,
      by: unique(group.map((b) => b.author)).join(', '),
      flags: unique(group.flatMap((b) => b.languages)),
      at: group[0].lastOpenedAt ?? group[0].importedAt,
    })),
    ...snippets.map((s) => ({ kind: 'snippet' as const, id: s.id, title: s.text, by: snippetByline(s), flags: [s.language], at: opened.get(s.id) ?? s.createdAt })),
  ];
  return items.sort((a, b) => b.at - a.at);
}

/** Search by title, artist, author or a snippet's text; a book by any of its versions */
export function matchesItem(item: LibraryItem, query: string): boolean {
  const titles = item.kind === 'book' ? item.group.map((b) => b.title) : [item.title];
  return [...titles, item.by].some((text) => matchesSearch(text, query));
}
