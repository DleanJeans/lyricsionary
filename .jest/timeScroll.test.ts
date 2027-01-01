import { isHandScroll, songFraction, timeScrollY } from '../src/utils/timeScroll';
import { spotifyMenuStatus } from '../src/utils/spotifyMenu';

describe('scrolling lyrics by song time (LYR-662)', () => {
  it('takes the current time out of the total', () => {
    expect(songFraction(60_000, 240_000)).toBe(0.25);
    expect(songFraction(300_000, 240_000)).toBe(1);
    expect(songFraction(5_000, 0)).toBeNull();
  });

  it('goes from the top of the lyrics to the bottom', () => {
    expect(timeScrollY(0, 2000, 500)).toBe(0);
    expect(timeScrollY(0.5, 2000, 500)).toBe(750);
    expect(timeScrollY(1, 2000, 500)).toBe(1500);
    // Lyrics that fit the screen stay put
    expect(timeScrollY(0.5, 400, 500)).toBe(0);
  });

  it('tells a scroll by hand from its own', () => {
    expect(isHandScroll(300, [])).toBe(false);
    expect(isHandScroll(102, [100, 102, 104])).toBe(false);
    expect(isHandScroll(240, [100, 102, 104])).toBe(true);
  });

  it('says in the menu that the lyrics scroll by time', () => {
    const playing = { timings: 'none' as const, isThisSong: true, isPlaying: true, queued: false, error: null };
    expect(spotifyMenuStatus(playing, 'Spotify', true)).toBe("Playing on Spotify, no synced lyrics, so they scroll by the song's time");
    expect(spotifyMenuStatus(playing)).toBe('Playing on Spotify, no synced lyrics');
  });
});
