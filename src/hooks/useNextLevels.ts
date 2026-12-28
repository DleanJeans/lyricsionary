import { useEffect, useState } from 'react';
import type { WordEntry } from '../types';
import { afterPaint } from '../utils/afterPaint';
import type { CefrProgress } from '../utils/cefr';
import { isStepClose, nextLevel, type NextLevel } from '../utils/levelReview';

const NONE: Record<string, NextLevel> = {};
/** Words come due while the levels stay on screen, so they're looked for again this often */
const AGAIN_MS = 60_000;

export const nextLevelKey = (p: Pick<CefrProgress, 'language' | 'skill'>) => `${p.language}|${p.skill}`;

/**
 * How each language's next step can be reached (nextLevel), by nextLevelKey, for the steps that are close. Worked out
 * once the levels are drawn, since it goes through the language's words; none until then, or with no `levels`.
 */
export function useNextLevels(levels: CefrProgress[] | null, words: WordEntry[], pool?: WordEntry[]): Record<string, NextLevel> {
  const [found, setFound] = useState<{ levels: CefrProgress[]; next: Record<string, NextLevel> } | null>(null);
  useEffect(() => {
    if (!levels?.some(isStepClose)) return;
    let live = true;
    const look = () =>
      void afterPaint(() => {
        if (!live) return;
        const now = Date.now();
        setFound({ levels, next: Object.fromEntries(levels.flatMap((p) => { const n = nextLevel(p, words, now, pool); return n ? [[nextLevelKey(p), n]] : []; })) });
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
