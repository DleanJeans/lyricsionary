import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { withoutPlaying } from '../src/utils/nowPlayingList';

const read = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');

describe('the playing song is listed once, on the Now playing card (LYR-632)', () => {
  const songs = [{ id: 'a' }, { id: 'b' }];
  const ids = (playing: string | null, locked: string | null = null) => withoutPlaying(songs, playing, locked, (s) => s.id).map((s) => s.id);

  it('leaves its card out, and brings it back when nothing saved plays', () => {
    expect(ids('a')).toEqual(['b']);
    expect(ids(null)).toEqual(['a', 'b']);
  });

  it('keeps a song the quiz has locked, so its card says why it stays shut', () => {
    expect(ids('a', 'a')).toEqual(['a', 'b']);
    expect(ids('a', 'b')).toEqual(['b']);
  });

  it.each(['screens/LibraryScreen.tsx', 'screens/SongsScreen.tsx'])('%s lists what the card leaves', (file) => {
    const src = read(file);
    expect(src).toContain('onCardSong={setCardSong}');
    expect(src).toMatch(/data=\{listed(Songs)?\}/);
  });

  it('a search and Archived in Songs still list everything', () => {
    expect(read('screens/SongsScreen.tsx')).toContain('listQuery.trim() || (archivedCount && showArchived) ? null : cardSong');
  });
});
