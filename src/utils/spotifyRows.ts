import type { MusicSourceId } from './musicSources';

/** Every connected-state Spotify sidebar row is at least this tall, so gaps between one-line rows match. */
export const SPOTIFY_ROW_HEIGHT = 28;
export const SPOTIFY_TOGGLE_SIZE = 28;

/** The note under the music toggles: one is on but the picked source can't play yet */
export const SPOTIFY_NEEDS_TEXT = 'Connect Spotify above to use these.';
export const musicNeedsText = (source: MusicSourceId) => (source === 'phone' ? 'Allow notification access above to use these.' : SPOTIFY_NEEDS_TEXT);
export const musicNeedsService = (autoplay: boolean, songMode: boolean, connected: boolean) => (autoplay || songMode) && !connected;
