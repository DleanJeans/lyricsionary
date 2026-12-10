/** The Quiz pill's badge: "left/total" while a review runs, just the count outside one */
export function quizBadgeText(left: number, total?: number): string {
  return total && total > 0 ? `${left}/${total}` : String(left);
}

/** During a review the badge only counts that review (left/total); the due total never flashes while it's picking or loading */
export function reviewBadgeLeft(review: { finished?: boolean; total: number; index: number } | null | undefined): number {
  return review && !review.finished && review.total > 0 ? review.total - review.index : 0;
}
