declare const require: (path: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
import { coverKeyOf, itunesCoverOptions, matchingCover, needsCoverLookup, shownCover, spotifyCoverOptions } from '../src/utils/songCover';
import type { Song } from '../src/types';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const song = (extra: Partial<Song> = {}) => ({ id: 's', songName: 'Paper Lanterns', artistName: 'The Quiet Harbors', ...extra }) as Song;
const track = (name: string, artist: string, album: string) => ({
  uri: `spotify:track:${name}`,
  name,
  artists: [{ name: artist }],
  album: { name: album, images: [{ url: 'big', width: 640 }, { url: 'mid', width: 300 }, { url: 'small', width: 64 }] },
});

describe('LYR-550: song covers in Library > Songs', () => {
  it('shows a cover only of a track with the same title and artist', () => {
    const other = spotifyCoverOptions([track('Paper Lanterns at Night', 'The Quiet Harbors', 'A'), track('Paper Lanterns', 'Ola Brisk', 'B')]);
    expect(matchingCover(other, song())).toBeNull();
    const found = spotifyCoverOptions([
      track('Paper Lanterns (Live)', 'The Quiet Harbors', 'On Stage'),
      track('Paper Lanterns', 'The Quiet Harbors', 'Low Tide'),
    ]);
    expect(matchingCover(found, song())).toEqual({ url: 'mid', link: 'spotify:track:Paper Lanterns', source: 'spotify' });
    expect(matchingCover(found, song({ artistName: '' }))).toBeNull();
  });

  it("asks iTunes for a larger picture than it lists, with the song's page as its link", () => {
    const [option] = itunesCoverOptions([
      { artworkUrl100: 'https://a/x/100x100bb.jpg', trackViewUrl: 'https://music.apple.com/1', trackName: 'Paper Lanterns', artistName: 'The Quiet Harbors' },
      { trackName: 'No art' },
    ]);
    expect(option).toMatchObject({ url: 'https://a/x/300x300bb.jpg', link: 'https://music.apple.com/1', source: 'itunes' });
  });

  it('looks a song up once, again when renamed or once Spotify is connected, and never over a picked cover', () => {
    const itunes = { url: 'u', link: 'l', source: 'itunes' as const };
    const entry = { of: coverKeyOf(song()), art: itunes, triedSpotify: false };
    expect(needsCoverLookup(song(), undefined, false)).toBe(true);
    expect(needsCoverLookup(song(), entry, false)).toBe(false);
    expect(needsCoverLookup(song(), entry, true)).toBe(true);
    expect(needsCoverLookup(song(), { ...entry, triedSpotify: true }, true)).toBe(false);
    expect(needsCoverLookup(song({ songName: 'Other' }), entry, false)).toBe(true);
    expect(needsCoverLookup(song({ coverPick: 'none' }), undefined, true)).toBe(false);
    expect(shownCover(song(), entry)).toBe(itunes);
    expect(shownCover(song(), undefined)).toBeUndefined();
    expect(shownCover(song({ coverPick: 'none' }), entry)).toBeNull();
  });

  it('offers Change cover in a held song menu, with each cover linked to its service', () => {
    const screen = read('src/screens/SongsScreen.tsx');
    expect(screen).toContain('label="Change cover"');
    expect(screen).toContain('<CoverSourceLink art={cover} />');
  });
});

describe('LYR-601: song covers in Library > All', () => {
  it('shows a song cover as Songs does, looked up for the songs on screen, with the ring still there', () => {
    const screen = read('src/screens/LibraryScreen.tsx');
    expect(screen).toContain('<SongCoverArt art={cover} />');
    expect(screen).toContain('<CoverSourceLink art={cover} />');
    expect(screen).toContain('findCovers(listed.slice(from, from + onScreen.length + COVERS_AHEAD))');
    expect(screen).toContain("item.kind === 'song' && progress && progress.total > 0 && <ProgressRing");
  });
});

describe('LYR-646: the playing card always has a cover when one can be had', () => {
  it('shows the playing track\'s own cover, and looks up a song that isn\'t saved', () => {
    const card = read('src/components/NowPlayingCard.tsx');
    expect(read('src/services/spotify.ts')).toContain('coverUrl: spotifyCoverOptions([body.item])[0]?.url');
    expect(card).toContain("playback.coverUrl && playback.trackUri");
    expect(card).toContain('id: `playing:${playback.trackName}');
    expect(card).toContain('if (needsLookup) findOne(song);');
  });

  it("keeps a single song's lookup when a list asks for its own", () => {
    const store = read('src/store/useSongCovers.ts');
    expect(store).toContain('first.shift() ?? waiting.shift()');
    expect(store).toContain('first.push(song);');
  });
});
