/**
 * The "Review all N due words" strip, the way from Learn's Quiz mode to the review of every due word
 * (its language picker): shown over a review of just this song, and over the line-by-line quiz, which
 * otherwise has no way out to it (LYR-77)
 */
export function allDueStripShown(state: { reviewScope?: 'song' | string; reviewRunning: boolean; lineQuiz: boolean; allDueCount: number }): boolean {
  if (state.allDueCount <= 0) return false;
  if (state.reviewRunning) return state.reviewScope === 'song';
  return state.lineQuiz;
}
