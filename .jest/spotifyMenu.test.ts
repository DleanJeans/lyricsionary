import { showsSpotifyBar, showsSpotifyMenu, spotifyMenuStatus } from '../src/utils/spotifyMenu';

const base = { timings: 'none' as const, isThisSong: false, isPlaying: false, queued: false, error: null };

describe('Spotify header menu', () => {
  it('keeps the bar only for a playing song with synced lyrics', () => {
    expect(showsSpotifyBar({ timings: 'ready', isThisSong: true })).toBe(true);
    expect(showsSpotifyMenu({ timings: 'ready', isThisSong: true })).toBe(false);
  });

  it('moves every other state, including no synced lyrics, into the menu', () => {
    for (const timings of ['none', 'loading', 'ready'] as const) {
      expect(showsSpotifyBar({ timings, isThisSong: false })).toBe(false);
      expect(showsSpotifyMenu({ timings, isThisSong: false })).toBe(true);
    }
    expect(showsSpotifyMenu({ timings: 'none', isThisSong: true })).toBe(true);
  });

  it('keeps the no-synced-lyrics info in the menu', () => {
    expect(spotifyMenuStatus(base)).toBe('No synced lyrics found for this song');
    expect(spotifyMenuStatus({ ...base, isThisSong: true, isPlaying: true })).toBe('Playing on Spotify, no synced lyrics');
    expect(spotifyMenuStatus({ ...base, isThisSong: true })).toBe('Paused on Spotify, no synced lyrics');
    expect(spotifyMenuStatus({ ...base, timings: 'ready' })).toBe('Not playing on Spotify');
    expect(spotifyMenuStatus({ ...base, timings: 'ready', queued: true })).toBe('In your queue');
    expect(spotifyMenuStatus({ ...base, timings: 'loading' })).toBe('Looking for synced lyrics...');
    expect(spotifyMenuStatus({ ...base, error: 'Oops' })).toBe('Oops');
  });
});
