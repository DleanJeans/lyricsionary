/**
 * Whether a review is under way, from Review's picking of its words to its done screen: All | Songs | Books |
 * Snippets hides for that long (LYR-573). Before the review says anything, only one carried on after a reload is
 */
export function isReviewStarted(status: { label: string; counting?: boolean; finished: boolean } | null, resumed = false): boolean {
  if (!status) return resumed;
  if (status.finished) return false;
  return status.label !== 'Review' || !!status.counting;
}
