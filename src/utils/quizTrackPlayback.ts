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
/** How long a skip takes to land on Spotify before the new song can be seeked */
export const SKIP_LANDS_MS = 500;

/**
 * Plays a quiz song. While Spotify is on a playlist or album (`contextType`), the song is queued and
 * skipped to, so the playlist carries on after it instead of being left. Spotify lists the user's own
 * queued songs before the playlist's, and a new song goes after the user's, so the quiz song's place in
 * the queue is how many of the user's songs are ahead of it. Those are skipped, then queued again behind
 * the quiz song, right after the song that was playing (`currentUri`, which restarts from the beginning).
 * With too many of them, the song is played directly, which leaves the playlist.
 * Nothing audible changes before `beforeSwitch` (the old song's fade out) settles; queueing the song
 * happens meanwhile, so the fade costs no extra time (LYR-169).
 */
export async function playQuizTrackVia(player: QuizTrackPlayer, uri: string, startMs: number, contextType: string | null, currentUri?: string, beforeSwitch?: Promise<unknown>): Promise<void> {
  const switchNow = () => beforeSwitch?.catch(() => {});
  if (!contextType) {
    await switchNow();
    return player.play(uri, startMs);
  }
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
  await switchNow();
  if (at < 0 || at > MAX_SKIPPED_QUEUE) return player.play(uri, startMs);
  // The playing song comes back first, then the user's own queue
  const requeue = [...(currentUri && currentUri !== uri ? [currentUri] : []), ...queue.slice(0, at)];
  const requeueAll = async () => {
    // Behind the quiz song, in their old order, even if a skip failed
    for (const queued of requeue) await player.queue(queued).catch(() => {});
  };
  try {
    for (let i = 0; i <= at; i++) {
      if (i > 0) await player.sleep(150);
      await player.skipToNext();
    }
  } catch (e) {
    await requeueAll();
    throw e;
  }
  // The songs go back in the queue while the skip lands, instead of holding up the seek (LYR-169)
  const requeued = requeueAll();
  try {
    if (startMs > 0) {
      // Skipping needs a moment to land before it can be seeked
      await player.sleep(SKIP_LANDS_MS);
      await player.seek(startMs);
    }
  } finally {
    await requeued;
  }
}
