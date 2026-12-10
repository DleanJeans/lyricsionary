export interface QuizTrackPlayer {
  play(uri: string, startMs: number): Promise<void>;
  queue(uri: string): Promise<void>;
  /** The URI at the head of Spotify's queue */
  queueHead(): Promise<string | undefined>;
  skipToNext(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  sleep(ms: number): Promise<void>;
}

/**
 * Plays a quiz song. While Spotify is on a playlist or album (`contextType`), the song is queued and
 * skipped to, so the playlist carries on after it instead of being left. If the queue already holds
 * items, skipping would reach those first (Spotify can't reorder the queue), so the song is played
 * directly, which leaves the playlist.
 */
export async function playQuizTrackVia(player: QuizTrackPlayer, uri: string, startMs: number, contextType: string | null): Promise<void> {
  if (!contextType) return player.play(uri, startMs);
  await player.queue(uri);
  let head: string | undefined;
  // The queue can take a moment to show the new track
  for (let i = 0; i < 3; i++) {
    head = await player.queueHead();
    if (head === uri) break;
    await player.sleep(300);
  }
  if (head !== uri) return player.play(uri, startMs);
  await player.skipToNext();
  if (startMs > 0) {
    // Skipping needs a moment to land before it can be seeked
    await player.sleep(500);
    await player.seek(startMs);
  }
}
