import { Colors } from '../constants/theme';

/** The level colors at the score's bands (skills.ts scoreLevel), as the Total bar's gradient draws them */
const STOPS = [
  [0, Colors.masterySeen],
  [25, Colors.masteryRecognized],
  [50, Colors.masteryRecalled],
  [100, Colors.masteryKnown],
] as const;

export const SCORE_GRADIENT = `linear-gradient(to right, ${STOPS.map(([at, color]) => `${color} ${at}%`).join(', ')})`;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The gradient's color at a score, for a solid skill bar (LYR-582) */
export function scoreColor(score: number): string {
  const value = Math.max(0, Math.min(100, score));
  const next = STOPS.findIndex(([at]) => at >= value);
  const [to, toColor] = STOPS[next];
  const [from, fromColor] = STOPS[Math.max(0, next - 1)];
  const t = to === from ? 0 : (value - from) / (to - from);
  const a = channels(fromColor);
  const b = channels(toColor);
  return `#${a.map((c, i) => Math.round(c + (b[i] - c) * t).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
