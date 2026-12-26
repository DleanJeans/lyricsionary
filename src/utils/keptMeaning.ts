import type { WordContext } from '../types';
import { editDistance } from './editDistance';
import { hasSenses, meaningKeys, senseWord, sensePoints, skillPoints, type SenseSkill, type SkillWord } from './skills';
import { meaningKey } from './wordMeanings';

/** The most a line's new meaning starts with: it wasn't the one expected there */
const NEW_MEANING_POINTS = 50;

/** A typo fixed, or synonyms added around the old words: the same meaning still */
function isSameMeaning(from: string, to: string): boolean {
  const parts = to.split(';');
  if (from.split(';').every((part) => parts.includes(part))) return true;
  return editDistance(from, to) <= Math.max(1, Math.floor(Math.max(from.length, to.length) / 4));
}

/**
 * A word's only meaning changed on its line, after some of it was learned (LYR-450): the line was translated
 * another way, so the old meaning stays as a meaning with no line, keeping its progress, and the new one
 * starts at 50% (less when the old one had less). Undefined when the change is only an edit of the meaning.
 */
export function keptMeaning<C extends { context?: string; definition?: string; partOfSpeech?: WordContext['partOfSpeech'] }>(before: Omit<SkillWord, 'contexts'> & { contexts?: C[] }, contexts: C[]) {
  const was = meaningKeys(before);
  const now = meaningKeys({ language: before.language, contexts });
  if (was.length !== 1 || now.length !== 1) return undefined;
  const [from] = was;
  const [to] = now;
  if (isSameMeaning(from, to)) return undefined;
  if (!contexts.some((c) => c.context?.trim() && meaningKey(c.definition) === to)) return undefined;
  const points = hasSenses(before) ? sensePoints(before, from) : skillPoints(before, 'meaning') ?? 0;
  const old = before.contexts?.find((c) => meaningKey(c.definition) === from);
  if (!points || !old?.definition) return undefined;

  const kept = { context: '', definition: old.definition, partOfSpeech: old.partOfSpeech };
  const own = senseWord(before, from);
  let record: SenseSkill = before.senses?.[from] ?? { quizTypes: own.quizTypes, carry: own.skillCarry?.meaning };
  const added = Math.min(NEW_MEANING_POINTS, points);
  // Without its line the old meaning has fewer quiz types, which would change what its ticks are worth
  const alone = { ...before, contexts: [kept], senses: { [from]: record } };
  if (sensePoints(alone, from) !== points) record = { carry: { easy: Math.min(2, points / 25), hard: Math.max(0, points - 50) / 25 } };
  const senses: Record<string, SenseSkill> = { [from]: record, [to]: { carry: { easy: added / 25, hard: 0 } } };
  return { kept, senses, points: added, to };
}
