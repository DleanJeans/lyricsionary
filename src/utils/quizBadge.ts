/** The Quiz pill's badge: "left/total" while a review runs, just the count outside one */
export function quizBadgeText(left: number, total?: number): string {
  return total && total > 0 ? `${left}/${total}` : String(left);
}

/** During a review the badge only counts that review (left/total); the due total never flashes while it's picking or loading */
export function reviewBadgeLeft(review: { finished?: boolean; total: number; index: number } | null | undefined): number {
  return review && !review.finished && review.total > 0 ? review.total - review.index : 0;
}

/** With no song and no review, the due total shows only once the screen has settled, so it doesn't flash while the app starts and a launch review opens */
export const idleDueBadge = (idle: boolean, due: number): number => (idle ? due : 0);
