/** The Quiz pill's badge: "left/total" while a review runs, just the count outside one */
export function quizBadgeText(left: number, total?: number): string {
  return total && total > 0 ? `${left}/${total}` : String(left);
}
