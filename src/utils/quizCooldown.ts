import type { WordEntry } from '../types';

/** How long a newly saved word isn't quizzed on its card (LYR-348) */
export const NEW_WORD_COOLDOWN_MS = 60 * 60 * 1000;

export const isNewlySaved = (entry: Pick<WordEntry, 'savedAt'> | null | undefined, now: number) =>
  !!entry?.savedAt && now - entry.savedAt < NEW_WORD_COOLDOWN_MS;

/**
 * Whether the tapped word's card skips its quiz: the word was saved within the hour. The tap that saves a new
 * word still asks (LYR-335), until that word's Word Details has been opened, which shows the answer.
 */
export const quizCoolingDown = (
  entry: Pick<WordEntry, 'savedAt'> | null | undefined,
  { savingTap, lookedUp }: { savingTap: boolean; lookedUp: boolean },
  now: number
) => isNewlySaved(entry, now) && (!savingTap || lookedUp);
