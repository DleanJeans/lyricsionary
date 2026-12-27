declare const require: (path: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
import { comparePlain, songsToCount } from '../src/utils/songCounting';
import type { Song } from '../src/types';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

const song = (id: string, extra: Partial<Song> = {}) =>
  ({ id, songName: id, artistName: '', lyrics: '', translations: [], ...extra }) as unknown as Song;

describe('LYR-161: Songs shows whole song cards right away', () => {
  const songs = [
    song('b', { lastOpenedAt: 1, openCount: 9, originalLanguages: ['french'] }),
    song('c', { lastOpenedAt: 3, openCount: 1, originalLanguages: ['german'] }),
    song('a', { lastOpenedAt: 2, openCount: 5, originalLanguages: ['italian'] }),
  ];
  const ids = (list: Song[]) => list.map((s) => s.id);

  it('counts the songs first in the order the list shows them', () => {
    expect(ids(songsToCount(songs, 2, comparePlain('lastOpened')))).toEqual(['c', 'a']);
    expect(ids(songsToCount(songs, 2, comparePlain('openCount')))).toEqual(['b', 'a']);
    expect(ids(songsToCount(songs, 2, comparePlain('aZ')))).toEqual(['a', 'b']);
    expect(ids(songsToCount(songs, 2, comparePlain('zA')))).toEqual(['c', 'b']);
  });

  it('counts the songs the list shows (e.g. a picked language) before the rest', () => {
    const french = (s: Song) => (s.originalLanguages ?? []).includes('french');
    expect(ids(songsToCount(songs, 1, comparePlain('lastOpened'), french))).toEqual(['b']);
  });

  it('gives every song once all are counted, and none before', () => {
    expect(songsToCount(songs, 3, comparePlain('lastOpened'))).toBe(songs);
    expect(songsToCount(songs, 0, comparePlain('lastOpened'))).toEqual([]);
  });

  it('is drawn when it is first opened, not out of sight as the app opens (LYR-515)', () => {
    expect(read('src/navigation/AppNavigator.tsx')).toMatch(/name="Songs" component=\{SongsScreen\} options=\{libraryOptions\} \/>/);
    expect(read('src/navigation/AppNavigator.tsx')).not.toContain('lazy: false');
  });

  it('counts the songs that fill the screen before its first frame, then the ones on screen and the next few', () => {
    const src = read('src/screens/SongsScreen.tsx');
    expect(src).toContain('const firstCount = songsShownRef.current ? FIRST_COUNTED : countedBehind;');
    expect(src).toMatch(/songsToCount\(songs, firstCount, comparePlain\(/);
    expect(src).toMatch(/filteredSongs\.slice\(from, from \+ onScreen\.length \+ COUNT_AHEAD\)/);
    // Out of sight, only the first ones are counted, two at a time
    expect(src).toMatch(/if \(songsShownRef\.current\) setCountedIds\(/);
    // A card still to be counted keeps the ring's place, so the text doesn't shift when it fills in
    expect(src).toContain('counting={counting && !wordProgress.has(item.id)}');
  });

  it('draws a card again only when something it shows changes', () => {
    expect(read('src/screens/SongsScreen.tsx')).toContain('const SongCard = React.memo(');
    expect(read('src/screens/LibraryScreen.tsx')).toContain('const LibraryCard = React.memo(');
  });
});
