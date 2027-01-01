import { readFileSync } from 'fs';
import { join } from 'path';

const read = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');

describe('the now-playing card (LYR-618)', () => {
  it.each(['screens/LibraryScreen.tsx', 'screens/SongsScreen.tsx'])('%s shows it above the saved cards, on phones', (file) => {
    const src = read(file);
    expect(src).toMatch(/<SpotifyNowPlaying\s+card/);
    expect(src).toMatch(/Platform\.OS (!==|===) 'web'/);
  });

  it('has Open or Get lyrics, Pause or Play, and the song progress', () => {
    const src = read('components/NowPlayingCard.tsx');
    expect(src).toContain("saved ? 'Open' : 'Get lyrics'");
    expect(src).toContain("playback.isPlaying ? 'Pause' : 'Play'");
    expect(src).toContain('<SongProgress');
    expect(src).not.toContain('numberOfLines');
  });

  it('is short on phones: buttons beside the cover link, progress on the bottom edge (LYR-672)', () => {
    const src = read('components/NowPlayingCard.tsx');
    expect(src).toContain('<View style={{ width: cover }}>{link}</View>');
    expect(src).toContain('<View style={styles.phoneButtons}>{actions}</View>');
    expect(src).toContain('<SongProgress playback={playback} color={accent} edge />');
  });

  it('stays while paused from the card', () => {
    expect(read('components/SpotifyNowPlaying.tsx')).toContain('asCard && pausedHere === trackKey');
  });
});
