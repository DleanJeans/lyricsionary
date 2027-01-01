import type { SpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';

type SyncState = Pick<SpotifyLyricsSync, 'timings' | 'isThisSong' | 'isPlaying' | 'queued' | 'error'>;

/** The full controls bar shows only while this song plays with synced lyrics; every other state lives in the header's music menu */
export function showsSpotifyBar(sync: Pick<SpotifyLyricsSync, 'timings' | 'isThisSong'>): boolean {
  return sync.timings === 'ready' && sync.isThisSong;
}

/** The header's icon also stands in for a bar swiped away, as the way to bring it back (LYR-616) */
export function showsSpotifyMenu(sync: Pick<SpotifyLyricsSync, 'timings' | 'isThisSong'>, barHidden = false): boolean {
  return barHidden || !showsSpotifyBar(sync);
}

/** The line at the top of the music menu, or null when there is nothing to say */
export function spotifyMenuStatus(sync: SyncState, where = 'Spotify', autoScrolls = false): string | null {
  if (sync.error) return sync.error;
  if (sync.timings === 'loading') return 'Looking for synced lyrics...';
  if (sync.timings === 'none') {
    if (!sync.isThisSong) return sync.queued ? 'No synced lyrics found for this song. In your queue' : 'No synced lyrics found for this song';
    if (!sync.isPlaying) return `Paused on ${where}, no synced lyrics`;
    return autoScrolls ? `Playing on ${where}, no synced lyrics, so they scroll by the song's time` : `Playing on ${where}, no synced lyrics`;
  }
  if (!sync.isThisSong) return sync.queued ? 'In your queue' : `Not playing on ${where}`;
  return null;
}
