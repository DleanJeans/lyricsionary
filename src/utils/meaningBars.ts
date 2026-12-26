import { hasSenses, meaningKeys, sensePoints, skillPoints, type SkillSetting, type SkillWord } from './skills';

export interface MeaningBar {
  /** The saved word holding the meaning; none yet for a meaning not saved */
  id?: string;
  points: number;
}

/**
 * The Meaning bar of each meaning a saved word holds, by meaningKey (LYR-424). `words` is the looked-up
 * word, then its base and forms, which share their context cards: the first one with a meaning keeps its bar.
 */
export function meaningBars(words: (SkillWord & { id: string })[]): Record<string, MeaningBar> {
  const bars: Record<string, MeaningBar> = {};
  for (const word of words) {
    for (const key of meaningKeys(word)) {
      if (bars[key]) continue;
      bars[key] = { id: word.id, points: hasSenses(word) ? sensePoints(word, key) : skillPoints(word, 'meaning') ?? 0 };
    }
  }
  return bars;
}

/**
 * The width of the pills' column: the widest pill, so long words fit, up to about half the row (a longer
 * one rolls). Undefined until the row and a pill are measured.
 */
export function pillColumnWidth(pills: number[], row: number): number | undefined {
  return row && pills.length ? Math.min(Math.ceil(Math.max(...pills)), Math.round(row * 0.46)) : undefined;
}

/** What tapping a half of a bar sets: up to that half, or back down a step when it is the last one filled */
export function barTapValue(points: number, half: 1 | 2): SkillSetting {
  return (points === half * 50 ? (half - 1) * 50 : half * 50) as SkillSetting;
}
