import { formatSongTime, glideY, isHandScroll, songFraction, timeScrollY } from '../src/utils/timeScroll';
import { spotifyMenuStatus } from '../src/utils/spotifyMenu';

describe('scrolling lyrics by song time (LYR-662)', () => {
  it('takes the current time out of the total', () => {
    expect(songFraction(60_000, 240_000)).toBe(0.25);
    expect(songFraction(300_000, 240_000)).toBe(1);
    expect(songFraction(5_000, 0)).toBeNull();
  });

  it('counts from where the singing starts, staying at the top through the intro', () => {
    expect(songFraction(8_000, 192_000, 12)).toBe(0);
    expect(songFraction(102_000, 192_000, 12)).toBe(0.5);
    expect(songFraction(192_000, 192_000, 12)).toBe(1);
    expect(songFraction(5_000, 10_000, 12)).toBe(0);
    expect(formatSongTime(7.9)).toBe('0:07');
    expect(formatSongTime(92)).toBe('1:32');
  });

  it('goes from the top of the lyrics to the bottom', () => {
    expect(timeScrollY(0, 2000, 500)).toBe(0);
    expect(timeScrollY(0.5, 2000, 500)).toBe(750);
    expect(timeScrollY(1, 2000, 500)).toBe(1500);
    // Lyrics that fit the screen stay put
    expect(timeScrollY(0.5, 400, 500)).toBe(0);
  });

  it('glides at the song\'s speed and never steps back for a wobbling reading', () => {
    // On time: 20px a second is a third of a pixel per frame
    expect(glideY(100, 100, 0.02, 16)).toBeCloseTo(100.32);
    // A reading a little behind or ahead only changes the pace
    expect(glideY(100, 90, 0.02, 16)).toBeGreaterThanOrEqual(100);
    expect(glideY(100, 90, 0.02, 16)).toBeLessThan(100.32);
    expect(glideY(100, 110, 0.02, 16)).toBeGreaterThan(100.32);
    expect(glideY(100, 110, 0.02, 16)).toBeLessThan(101);
    // A seek is eased to, either way
    expect(glideY(100, 700, 0.02, 30)).toBeCloseTo(160);
    expect(glideY(700, 100, 0.02, 30)).toBeCloseTo(640);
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
