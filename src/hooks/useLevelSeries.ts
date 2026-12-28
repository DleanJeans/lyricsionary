import { useMemo } from 'react';
import { useStore } from '../store/useStore';
import { cefrSkills } from '../utils/cefr';
import { countSkills, isLevelHistory, LEVEL_HISTORY_KEY, levelSeries, type LevelHistory, type LevelSeries } from '../utils/levelHistory';
import type { Skill } from '../utils/skills';
import { usePersistedState } from './usePersistedState';

const NONE: LevelHistory = {};

/** Words by day for the growth graphs, up to now or the end of a past review's day; `of` gives a language's skill */
export function useLevelSeries(languages: string[], until?: number): (language: string, skill: Skill | 'average') => LevelSeries {
  const [history] = usePersistedState<LevelHistory>(LEVEL_HISTORY_KEY, NONE, isLevelHistory);
  const words = useStore((s) => s.words);
  const lists = useStore((s) => s.knownLists);
  const batches = useStore((s) => s.knownBatches);
  const speakingOff = useStore((s) => s.speakingOff);
  const key = languages.join('|');
  return useMemo(() => {
    const now = Date.now();
    const counted = new Map(
      languages.map((language) => {
        const { skills, average } = cefrSkills(words, language, lists);
        return [language, { current: countSkills(words, batches, language), totals: [...skills, average] }];
      })
    );
    const kept = new Map<string, LevelSeries>();
    return (language, skill) => {
      const id = `${language}|${skill}`;
      let series = kept.get(id);
      if (!series) {
        const { current, totals } = counted.get(language)!;
        const parts = totals.find((p) => p.skill === skill)?.parts;
        series = levelSeries(history, language, skill, { current, total: parts ? parts.whole + parts.partial : 0, now, until });
        kept.set(id, series);
      }
      return series;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, words, lists, batches, speakingOff, key, until]);
}
