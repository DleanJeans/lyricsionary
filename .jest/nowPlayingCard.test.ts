import { readFileSync } from 'fs';
import { join } from 'path';

const read = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');

describe('the now-playing card (LYR-618)', () => {
  it.each(['screens/LibraryScreen.tsx', 'screens/SongsScreen.tsx'])('%s shows it above the saved cards, on phones', (file) => {
    const src = read(file);
    expect(src).toMatch(/<SpotifyNowPlaying\s+card/);
    expect(src).toMatch(/Platform\.OS (!==|===) 'web'/);
  });

  it('has Learn or Get lyrics, Pause or Play, and the song progress', () => {
    const src = read('components/NowPlayingCard.tsx');
    expect(src).toContain("saved ? 'Learn' : 'Get lyrics'");
    expect(src).toContain("playback.isPlaying ? 'Pause' : 'Play'");
    expect(src).toContain('<SongProgress');
    expect(src).not.toContain('numberOfLines');
  });

  it('stays while paused from the card', () => {
    expect(read('components/SpotifyNowPlaying.tsx')).toContain('card && pausedHere === trackKey');
  });
});
