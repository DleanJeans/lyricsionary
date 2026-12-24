/** The number shown `elapsed` ms into a count from `from` to `to`, after `delay`, on an ease-out curve like the bars */
export function countValue(from: number, to: number, elapsed: number, duration: number, delay = 0): number {
  const t = Math.max(0, Math.min(1, (elapsed - delay) / duration));
  const eased = 1 - Math.pow(1 - t, 3);
  return Math.round(from + (to - from) * eased);
}
