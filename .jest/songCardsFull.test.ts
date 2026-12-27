declare const require: (path: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
import { comparePlain, songsToCount, songsCountBehind } from '../src/utils/songCounting';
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

  it('mounts Songs with the app (not lazily on the first tap), so its cards are counted behind Learn', () => {
    expect(read('src/navigation/AppNavigator.tsx')).toMatch(/name="Songs" component=\{SongsScreen\} options=\{\{ lazy: false \}\}/);
  });

  it('counts behind Learn and waits behind other screens, so Words is not slowed (LYR-489)', () => {
    expect(songsCountBehind('Songs')).toBe(true);
    expect(songsCountBehind('Learn')).toBe(true);
    for (const screen of ['Words', 'Books', 'Read', 'Editor', undefined]) expect(songsCountBehind(screen)).toBe(false);
    const src = read('src/screens/SongsScreen.tsx');
    expect(src).toContain('songsCountBehind(tabs.routes[tabs.index]?.name)');
    expect(src).toContain('setStatsCount((count) => Math.max(count, FIRST_COUNTED))');
  });

  it('counts the songs that fill the screen before its first frame when it is opened', () => {
    const src = read('src/screens/SongsScreen.tsx');
    expect(src).toMatch(/useState\(\(\) => \(navigation\.isFocused\(\) \? FIRST_COUNTED : 0\)\)/);
    expect(src).toMatch(/songsToCount\(songs, statsCount, comparePlain\(/);
    // A card still to be counted keeps the ring's place, so the text doesn't shift when it fills in
    expect(src).toMatch(/counting && !wordProgress\.has\(item\.id\) \?/);
  });
});
