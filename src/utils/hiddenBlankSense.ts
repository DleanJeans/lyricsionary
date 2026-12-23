import { meaningKey } from './wordMeanings';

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
