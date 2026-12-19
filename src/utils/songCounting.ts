import type { Song } from '../types';

/** The Songs sorts that only need what a song already holds, not its counted progress */
export type PlainSongSort = 'lastOpened' | 'openCount' | 'aZ' | 'zA';

/** How the Songs list orders songs for a sort that needs no counted progress */
export function comparePlain(mode: PlainSongSort): (a: Song, b: Song) => number {
  switch (mode) {
    case 'lastOpened':
      return (a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0);
    case 'openCount':
      return (a, b) => (b.openCount ?? 0) - (a.openCount ?? 0);
    case 'aZ':
      return (a, b) => a.songName.toLowerCase().localeCompare(b.songName.toLowerCase());
    case 'zA':
      return (a, b) => b.songName.toLowerCase().localeCompare(a.songName.toLowerCase());
  }
}

/**
 * The songs whose progress is counted so far: the first `count` in the order the list shows them, the
 * ones the list shows (e.g. in the picked languages) before the rest, so the cards at the top of the list
 * are the first to be drawn whole.
 */
export function songsToCount(songs: Song[], count: number, compare: (a: Song, b: Song) => number, isListed: (song: Song) => boolean = () => true): Song[] {
  if (count >= songs.length) return songs;
  if (count <= 0) return [];
  return [...songs]
    .sort((a, b) => Number(isListed(b)) - Number(isListed(a)) || compare(a, b))
    .slice(0, count);
}
