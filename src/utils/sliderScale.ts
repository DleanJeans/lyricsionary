/** Up to this total the How many slider is linear (every step is wide enough to hit); above it, logarithmic */
export const LINEAR_SLIDER_MAX = 50;

/** Slider position (0..1) to a count from 1 to max */
export function sliderValueAt(t: number, max: number): number {
  const c = Math.max(0, Math.min(1, t));
  if (max <= 1) return 1;
  const raw = max <= LINEAR_SLIDER_MAX ? 1 + c * (max - 1) : Math.exp(c * Math.log(max));
  return Math.max(1, Math.min(max, Math.round(raw)));
}

/** A count from 1 to max to its slider position (0..1) */
export function sliderPositionOf(value: number, max: number): number {
  if (max <= 1) return 0;
  const v = Math.max(1, Math.min(max, value));
  return max <= LINEAR_SLIDER_MAX ? (v - 1) / (max - 1) : Math.log(v) / Math.log(max);
}
