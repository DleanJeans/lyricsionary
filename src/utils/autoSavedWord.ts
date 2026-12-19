// The word Learn saved as a new word when it was selected. Ignoring that word right after also deletes
// that entry, while a word saved earlier is left as it is.
let autoSaved: { word: string; language: string } | null = null;

export const markAutoSaved = (word: string, language: string) => {
  autoSaved = { word: word.toLowerCase(), language };
};

export const clearAutoSaved = () => {
  autoSaved = null;
};

export const isAutoSaved = (word: string, language: string) =>
  !!autoSaved && autoSaved.word === word.toLowerCase() && autoSaved.language === language;

/** Ignores `word`; when its entry was autosaved by selecting it, the entry is deleted too */
export async function ignoreAndDropAutoSaved(
  word: string,
  language: string,
  entry: { id: string; contexts: unknown[] } | undefined,
  ignore: () => Promise<void> | void,
  remove: (id: string) => Promise<void> | void,
) {
  const drop = isAutoSaved(word, language) && !!entry && entry.contexts.length <= 1;
  await ignore();
  if (drop) await remove(entry!.id);
  if (isAutoSaved(word, language)) clearAutoSaved();
}

/**
 * The tap (word, line and place in it) whose word has been saved, kept while it stays selected. A word
 * deleted while still selected, e.g. in Word Details opened over Learn, then isn't saved again as a new
 * word at 0% by that same tap (LYR-159). Ignoring it forgets the tap, so unignoring saves it again.
 */
export function savedTapAfter(prev: string | null, tap: string | null, saved: boolean, ignored: boolean): string | null {
  if (!tap || ignored) return null;
  if (saved) return tap;
  return prev === tap ? prev : null;
}
