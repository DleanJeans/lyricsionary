export type SegmentTone = 'primary' | 'success' | 'warning' | 'danger';

/** A review bar segment's tone: success when right, warning when right but off by accents or helped by a hint, danger when wrong */
export function segmentTone(correct: boolean | undefined, partial?: 'close' | 'hinted'): SegmentTone {
  if (correct === undefined) return 'primary';
  if (!correct) return 'danger';
  return partial ? 'warning' : 'success';
}

/** Whether the header shows a cancel button: inline (Quiz mode) reviews have no dialog close, so a running session gets one */
export function showsCancelReview(inline: boolean | undefined, inSession: boolean, finished: boolean): boolean {
  return !!inline && inSession && !finished;
}

/** The cancel button goes back to setup (the language picker with several languages, else the count picker); points already earned stay */
export function cancelReviewLabel(hasLanguagePicker: boolean, warmUp = false): string {
  if (warmUp) return 'Skip the rest of the warm-up';
  return hasLanguagePicker ? 'Cancel review: back to choosing languages' : 'Cancel review: back to choosing how many';
}

/**
 * How many "Once more" bars sit under each first-try bar: each missed word's retry goes under its own red bar, in the order they were missed;
 * a line that missed several words has more retries than red bars, so the extra ones share its bar
 */
export function retryColumns(firstResults: boolean[], firstTotal: number, retryCount: number): number[] {
  const columns = Array<number>(firstTotal).fill(0);
  const reds = firstResults.flatMap((ok, i) => (ok || i >= firstTotal ? [] : [i]));
  if (!reds.length) return columns;
  for (let r = 0; r < retryCount; r++) columns[reds[Math.min(r, reds.length - 1)]]++;
  return columns;
}
