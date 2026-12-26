import { meaningKey } from './wordMeanings';
import type { PartOfSpeech } from './partOfSpeech';

/** The empty "Not from a song" context a word opened without a line starts with: not shown until it's used (LYR-145) */
export const isHiddenBlank = (block: { blank?: boolean; context: string; definition: string }) =>
  !!block.blank && !block.context.trim() && !block.definition.trim();

interface Sense {
  context: string;
  definition: string;
  emoji?: string;
  ipa?: string;
  songId?: string;
  bookId?: string;
  isNew?: boolean;
  ownerId?: string;
}

/**
 * A saved context that is only a meaning, with no line, song or book, e.g. the one a base form is saved with
 * (LYR-299): not shown beside a line that has that meaning already, or beside any line when it is another
 * word's (the base's, on a form's page). It stays saved, as the word's meaning
 */
export const isHiddenBare = (block: Sense, all: Sense[]) => {
  if (block.isNew || block.context.trim() || !block.definition.trim() || block.songId || block.bookId || block.emoji || block.ipa) return false;
  const lines = all.filter((other) => other.context.trim());
  if (block.ownerId) return lines.length > 0;
  return lines.some((other) => meaningKey(other.definition) === meaningKey(block.definition));
};

/**
 * A base form is saved with a copy of the meaning its form had (LYR-299). Changing that meaning on the form's line
 * changes the copy too, unless another line still uses the old one. `stored` is the form's contexts as saved
 */
export function followLineMeanings<T extends Sense & { occurrence?: number; partOfSpeech?: PartOfSpeech }>(
  stored: { context: string; definition?: string; songId?: string; bookId?: string; occurrence?: number }[],
  senses: T[]
): T[] {
  const place = (s: { context: string; songId?: string; bookId?: string; occurrence?: number }) =>
    [s.context, s.songId ?? '', s.bookId ?? '', s.occurrence || 1].join('\u0000');
  const used = new Set(senses.filter((s) => s.context.trim()).map((s) => meaningKey(s.definition)));
  return senses.map((sense) => {
    const key = meaningKey(sense.definition);
    if (!sense.ownerId || !key || sense.context.trim() || sense.songId || sense.bookId || sense.emoji || sense.ipa || used.has(key)) return sense;
    for (const was of stored) {
      if (!was.context.trim() || meaningKey(was.definition) !== key) continue;
      const now = senses.find((s) => !s.ownerId && place(s) === place(was) && s.definition.trim());
      if (now) return { ...sense, definition: now.definition, partOfSpeech: now.partOfSpeech };
    }
    return sense;
  });
}
