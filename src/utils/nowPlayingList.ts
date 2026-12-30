/**
 * The list without the song that's on the Now playing card, so it isn't there twice (LYR-632). One the quiz has
 * locked stays, as its card says why it won't open.
 */
export function withoutPlaying<T>(items: T[], playingId: string | null, lockedId: string | null, songIdOf: (item: T) => string | undefined): T[] {
  return playingId && playingId !== lockedId ? items.filter((item) => songIdOf(item) !== playingId) : items;
}
