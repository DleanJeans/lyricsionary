export interface QuizTrackPlayer {
  play(uri: string, startMs: number): Promise<void>;
  queue(uri: string): Promise<void>;
  /** The URIs in Spotify's queue, in play order */
  queueUris(): Promise<string[]>;
  skipToNext(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  sleep(ms: number): Promise<void>;
}

/** More queued songs than this aren't skipped past and re-added (each is a request to Spotify) */
export const MAX_SKIPPED_QUEUE = 12;

/**
 * Plays a quiz song. While Spotify is on a playlist or album (`contextType`), the song is queued and
 * skipped to, so the playlist carries on after it instead of being left. Spotify lists the user's own
 * queued songs before the playlist's, and a new song goes after the user's, so the quiz song's place in
 * the queue is how many of the user's songs are ahead of it. Those are skipped, then queued again behind
 * the quiz song, right after the song that was playing (`currentUri`, which restarts from the beginning).
 * With too many of them, the song is played directly, which leaves the playlist.
 */
export async function playQuizTrackVia(player: QuizTrackPlayer, uri: string, startMs: number, contextType: string | null, currentUri?: string): Promise<void> {
  if (!contextType) return player.play(uri, startMs);
  await player.queue(uri);
  let queue: string[] = [];
  let at = -1;
  // The queue can take a moment to show the new track
  for (let i = 0; i < 3; i++) {
    queue = await player.queueUris();
    at = queue.indexOf(uri);
    if (at >= 0) break;
    await player.sleep(300);
  }
  if (at < 0 || at > MAX_SKIPPED_QUEUE) return player.play(uri, startMs);
  // The playing song comes back first, then the user's own queue
  const requeue = [...(currentUri && currentUri !== uri ? [currentUri] : []), ...queue.slice(0, at)];
  try {
    for (let i = 0; i <= at; i++) {
      if (i > 0) await player.sleep(150);
      await player.skipToNext();
    }
  } finally {
    // Behind the quiz song, in their old order, even if a skip failed
    for (const queued of requeue) await player.queue(queued).catch(() => {});
  }
  if (startMs > 0) {
    // Skipping needs a moment to land before it can be seeked
    await player.sleep(500);
    await player.seek(startMs);
  }
}
