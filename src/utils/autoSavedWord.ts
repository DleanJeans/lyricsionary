import { isSameLanguage } from '../constants/languages';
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
  !!autoSaved && autoSaved.word === word.toLowerCase() && isSameLanguage(autoSaved.language, language);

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

/**
 * Whether a tapped word's lookup goes on after it was saved from its card while loading, e.g. a skill set on
 * the new word card: it's saved with no line yet, which the lookup then adds with its meaning (LYR-316).
 */
export const awaitsTapContext = (entry: { contexts: unknown[] } | undefined, ignored: boolean): boolean =>
  !!entry && !entry.contexts.length && !ignored;

/**
 * What the finished lookup adds to a word saved from its card while loading: the tapped line with its meaning,
 * and the IPA and recordings the card didn't have yet. A line-opening capital goes to the looked-up lowercase.
 */
export function tapChanges<C, A>(
  entry: { word: string; pronunciation?: string; audio?: A[] },
  found: { word: string; context: C; ipa?: string; audio?: A[] },
) {
  return {
    contexts: [found.context],
    ...(!entry.pronunciation && found.ipa ? { pronunciation: found.ipa } : {}),
    ...(!entry.audio && found.audio ? { audio: found.audio } : {}),
    ...(found.word !== entry.word && found.word === entry.word.toLowerCase() ? { word: found.word } : {}),
  };
}

/**
 * What a tap on a word does: look it up to save it ('save'), look it up to add its line to the entry its card
 * just saved with Auto save off ('fromCard'), or nothing.
 */
export function tapRun(autoSave: boolean, saved: boolean, sameUnsavedTap: boolean, entry: { contexts: unknown[] } | undefined): 'save' | 'fromCard' | 'none' {
  if (!saved) return autoSave ? 'save' : 'none';
  return !autoSave && sameUnsavedTap && awaitsTapContext(entry, false) ? 'fromCard' : 'none';
}
