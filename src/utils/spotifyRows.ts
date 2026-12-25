/** Every connected-state Spotify sidebar row is at least this tall, so gaps between one-line rows match. */
export const SPOTIFY_ROW_HEIGHT = 28;
export const SPOTIFY_TOGGLE_SIZE = 28;

/** The note under the music toggles: one is on but no music service is connected */
export const SPOTIFY_NEEDS_TEXT = 'Needs a music service. Connect Spotify below to use these.';
export const musicNeedsService = (autoplay: boolean, songMode: boolean, connected: boolean) => (autoplay || songMode) && !connected;
