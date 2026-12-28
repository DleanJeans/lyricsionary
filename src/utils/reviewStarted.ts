/**
 * Whether a review is under way, from Review's picking of its words to its done screen: All | Songs | Books |
 * Snippets hides for that long (LYR-573). Before the review says anything, only one that opens at its
 * first word is: carried on after a reload, or started with its words picked (LYR-591)
 */
export function isReviewStarted(status: { label: string; counting?: boolean; finished: boolean } | null, opensAsking = false): boolean {
  if (!status) return opensAsking;
  if (status.finished) return false;
  return status.label !== 'Review' || !!status.counting;
}
