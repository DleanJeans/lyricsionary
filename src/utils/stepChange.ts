/** Where a step's change is when the bar's shared progress is t (0-1): the points run from before to after along ONE curve, so the steps fill one after another */
export function stepChange(k: number, before: number, after: number, t: number) {
  'worklet';
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const was = clamp((before - k * 25) / 25);
  const cur = clamp((before + (after - before) * t - k * 25) / 25);
  return { left: Math.min(was, cur), size: Math.abs(cur - was), was, cur };
}

