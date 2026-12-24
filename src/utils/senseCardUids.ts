/** What tells one of Word Details' context cards from another, apart from what is typed in it */
export interface SenseCardPlace {
  context: string;
  songId?: string;
  bookId?: string;
  occurrence?: number;
}

const samePlace = (a: SenseCardPlace & { ownerId?: string }, b: SenseCardPlace, ownerId: string | undefined) =>
  (a.ownerId ?? '') === (ownerId ?? '') &&
  a.context === b.context &&
  (a.songId ?? '') === (b.songId ?? '') &&
  (a.bookId ?? '') === (b.bookId ?? '') &&
  (a.occurrence || 1) === (b.occurrence || 1);

/**
 * When Word Details fills its form in again for the same word, e.g. right after Save word, a card for the same line
 * keeps the uid it had: the card stays on screen and stays open, and isn't drawn again from scratch (LYR-270). Each
 * card's uid is given out once; a line the form didn't show gets a new one.
 */
export function senseUidPicker(
  current: readonly (SenseCardPlace & { uid: number; ownerId?: string })[],
  mkUid: () => number
): (place: SenseCardPlace, ownerId?: string) => number {
  const free = [...current];
  return (place, ownerId) => {
    const i = free.findIndex((card) => samePlace(card, place, ownerId));
    return i >= 0 ? free.splice(i, 1)[0].uid : mkUid();
  };
}
