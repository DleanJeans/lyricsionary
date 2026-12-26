import { keptMeaning } from './keptMeaning';
import { hasSenses, meaningKeys, renamedMeaning, sensePoints, skillPoints, type SkillSetting, type SkillWord } from './skills';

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
 * meaningBars, plus the bar of a meaning edited in the form and not saved yet: it shows what the save
 * will keep (rekeySenses). `contextsOf` gives each word's contexts as the form has them.
 */
export function formMeaningBars<W extends SkillWord & { id: string }>(words: W[], contextsOf: (word: W) => NonNullable<SkillWord['contexts']>): Record<string, MeaningBar> {
  const bars = meaningBars(words);
  for (const word of words) {
    const contexts = contextsOf(word);
    const changed = keptMeaning(word, contexts);
    // The line's meaning changed for another: the old one stays and this one starts lower
    if (changed) {
      if (!bars[changed.to]) bars[changed.to] = { points: changed.points };
      continue;
    }
    const renamed = renamedMeaning(word, { ...word, contexts });
    // No id: the meaning isn't saved yet, so a tap on its bar saves the word first
    if (renamed && !bars[renamed.to] && bars[renamed.from]) bars[renamed.to] = { points: bars[renamed.from].points };
  }
  return bars;
}

/**
 * The room a measured pill needs. The web app measures in whole pixels, so a pill can be up to half a
 * pixel wider than measured, which is enough to cut its word to "…".
 */
export const pillRoom = (measured: number) => Math.ceil(measured) + 1;

/**
 * The width of the pills' column: the widest pill, so long words fit, up to about half the row (a longer
 * one rolls). Undefined until the row and a pill are measured.
 */
export function pillColumnWidth(pills: number[], row: number): number | undefined {
  return row && pills.length ? Math.min(pillRoom(Math.max(...pills)), Math.round(row * 0.46)) : undefined;
}

/** What tapping a half of a bar sets: up to that half, or back down a step when it is the last one filled */
export function barTapValue(points: number, half: 1 | 2): SkillSetting {
  return (points === half * 50 ? (half - 1) * 50 : half * 50) as SkillSetting;
}
