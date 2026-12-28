import { useEffect, useState } from 'react';
import type { WordEntry } from '../types';
import { afterPaint } from '../utils/afterPaint';
import type { CefrProgress } from '../utils/cefr';
import { nextLevel, type NextLevel } from '../utils/levelReview';

const NONE: Record<string, NextLevel> = {};
/** Words come due while the levels stay on screen, so they're looked for again this often */
const AGAIN_MS = 60_000;

export const nextLevelKey = (p: Pick<CefrProgress, 'language' | 'skill'>) => `${p.language}|${p.skill}`;

/**
 * How each language's next step can be reached (nextLevel), by nextLevelKey, for the steps due words can reach. Worked out
 * once the levels are drawn, since it goes through the language's words; none until then, or with no `levels`.
 */
export function useNextLevels(levels: CefrProgress[] | null, words: WordEntry[], pool?: WordEntry[]): Record<string, NextLevel> {
  const [found, setFound] = useState<{ levels: CefrProgress[]; next: Record<string, NextLevel> } | null>(null);
  useEffect(() => {
    if (!levels?.length) return;
    let live = true;
    const look = () =>
      void afterPaint(() => {
        const now = Date.now();
        const next: Record<string, NextLevel> = {};
        // One level at a time, so taps get through between them on an older phone
        const step = (i: number) => {
          if (!live) return;
          if (i === levels.length) return setFound({ levels, next });
          const reach = nextLevel(levels[i], words, now, pool);
          if (reach) next[nextLevelKey(levels[i])] = reach;
          setTimeout(() => step(i + 1), 0);
        };
        step(0);
      });
    look();
    const timer = setInterval(look, AGAIN_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [levels, words, pool]);
  // Another skill's or an answer's levels: what was found for the last ones doesn't stand for them
  return found && found.levels === levels ? found.next : NONE;
}
