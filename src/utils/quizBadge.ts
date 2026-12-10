/** The Quiz pill's badge: "position/total" (1/10) while a review runs, just the due count outside one */
export function quizBadgeText(count: number, total?: number): string {
  return total && total > 0 ? `${count}/${total}` : String(count);
}

/** During a review the badge only counts that review (position/total, like "Review 1 of 10"); the due total never flashes while it's picking or loading */
export function reviewBadgePosition(review: { finished?: boolean; total: number; index: number } | null | undefined): number {
  return review && !review.finished && review.total > 0 ? Math.min(review.index + 1, review.total) : 0;
}

/** With no song and no review, the due total shows only once the screen has settled, so it doesn't flash while the app starts and a launch review opens */
export const idleDueBadge = (idle: boolean, due: number): number => (idle ? due : 0);

/** Names on the Song | Review | Write switch (the 'quiz' mode is shown as Review) */
export const LEARN_MODE_LABELS = { song: 'Song', quiz: 'Review', write: 'Write' } as const;
