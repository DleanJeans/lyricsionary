import { SPOTIFY_ROW_HEIGHT, SPOTIFY_TOGGLE_SIZE } from '../src/utils/spotifyRows';

describe('Spotify sidebar rows', () => {
  it('uses a fixed row height tall enough for the toggle, so every gap matches', () => {
    expect(SPOTIFY_ROW_HEIGHT).toBeGreaterThanOrEqual(SPOTIFY_TOGGLE_SIZE);
  });
});
