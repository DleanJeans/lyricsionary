import type { WordEntry } from '../types';
import { afterLineBoost, skillPoints, type Skill } from './skills';
import { lineAnswerChanges } from './wordQuiz';
import { findSavedWord } from './wordForms';
import type { WriteResult } from './writeCompare';

/** A skill's points on a saved word before and after a checked sentence */
export interface WriteSkillGain {
  skill: Skill;
  from: number;
  to: number;
}

/** A saved word written right in a sentence, with the skills that got points */
export interface WriteGain {
  entry: WordEntry;
  skills: WriteSkillGain[];
}

/**
 * The saved words a checked sentence gives points to: Writing (not when built from DeepL's scrambled
 * words) and Meaning (a small boost, only while it isn't full yet). Every saved word written right is listed, with +0 on a skill that is already full.
 */
export function writeGains(words: WordEntry[], result: WriteResult, language: string, now: number): WriteGain[] {
  const seen = new Set<string>();
  const gains: WriteGain[] = [];
  for (const t of result.accepted ? result.guess : result.translation) {
    if (t.status !== 'right') continue;
    const entry = findSavedWord(words, t.text, language) ?? findSavedWord(words, t.text.toLowerCase(), language);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    const skills: WriteSkillGain[] = [];
    const add = (skill: Skill, after: WordEntry) => {
      const from = skillPoints(entry, skill) ?? 0;
      const to = skillPoints(after, skill) ?? 0;
      skills.push({ skill, from, to });
    };
    // Translate (LYR-190) grades the foreign words you understood: Meaning only
    if (!result.built && !result.foreign) add('writing', { ...entry, ...lineAnswerChanges(entry, 'write-sentence', true, now) });
    add('meaning', { ...entry, ...afterLineBoost(entry, now) });
    gains.push({ entry, skills });
  }
  return gains;
}
