import { musicNeedsService, SPOTIFY_NEEDS_TEXT } from '../src/utils/spotifyRows';

describe('musicNeedsService', () => {
  it('warns when a toggle is on and nothing is connected', () => {
    expect(musicNeedsService(true, false, false)).toBe(true);
    expect(musicNeedsService(false, true, false)).toBe(true);
  });
  it('is quiet when both toggles are off', () => {
    expect(musicNeedsService(false, false, false)).toBe(false);
  });
  it('is quiet once connected', () => {
    expect(musicNeedsService(true, true, true)).toBe(false);
  });
  it('names Spotify', () => {
    expect(SPOTIFY_NEEDS_TEXT).toMatch(/Spotify/);
  });
});
