import type { WordEntry } from '../types';
import { skillsForAll } from './skills';
import type { WiktionaryAudio } from './wiktionary';

/**
 * What the skill bars show for a word not saved yet: empty, or full for one on the known list. Setting a
 * skill on it saves the word first.
 */
export function unsavedSkillEntry(word: string, language: string, audio: WiktionaryAudio[] | undefined, listed: boolean): WordEntry {
  const blank = { id: '', word, language, contexts: [], masteryLevel: 'Seen', audio } as unknown as WordEntry;
  return listed ? { ...blank, ...skillsForAll(blank, 100, Date.now()) } : blank;
}
