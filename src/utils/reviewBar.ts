export type SegmentTone = 'primary' | 'success' | 'warning' | 'danger';

/** A review bar segment's tone: success when right, warning when right but off by accents or helped by a hint, danger when wrong */
export function segmentTone(correct: boolean | undefined, partial?: 'close' | 'hinted'): SegmentTone {
  if (correct === undefined) return 'primary';
  if (!correct) return 'danger';
  return partial ? 'warning' : 'success';
}
