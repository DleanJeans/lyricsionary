/**
 * What Word Details' form held when Save word was pressed. Right after a save the form counts as saved
 * until something in it changes again, whatever shape the stored word has taken (the store fills in parts
 * of speech and cleans contexts), so the button always goes away.
 */
export interface SaveFormState {
  language: string;
  pronunciation: string;
  pronunciationPT: string;
  note: string;
  senses: {
    context?: string; emoji?: string; ipa?: string; definition?: string; songId?: string;
    occurrence?: number; partOfSpeech?: string; definitionAt?: number; highlight?: { at: number; text: string }[]; hideAbove?: boolean; ownerId?: string;
  }[];
}

export function saveSnapshotKey(form: SaveFormState): string {
  const senses = form.senses
    .filter((s) => s.context || s.emoji || s.ipa || s.definition)
    .map((s) => [s.context || '', s.emoji || '', s.ipa || '', s.definition || '', s.songId || '', s.occurrence || 1, s.partOfSpeech || '', s.definitionAt ?? '', s.highlight ? JSON.stringify(s.highlight) : '', s.hideAbove ? 1 : '', s.ownerId || ''].join('|'))
    .sort();
  return JSON.stringify([form.language, form.pronunciation, form.pronunciationPT, form.note.trim(), senses]);
}

/** Which of Word Details' tabs differ between two forms' keys: Word has the language, IPA and note, Meanings the contexts (LYR-332) */
export function snapshotChanges(formKey: string, savedKey: string): { word: boolean; meanings: boolean } {
  if (formKey === savedKey) return { word: false, meanings: false };
  const [form, saved] = [formKey, savedKey].map((key) => JSON.parse(key) as unknown[]);
  const part = (key: unknown[], from: number, to: number) => JSON.stringify(key.slice(from, to));
  return { word: part(form, 0, 4) !== part(saved, 0, 4), meanings: part(form, 4, 5) !== part(saved, 4, 5) };
}

/** The label of Word Details' bottom button; it is hidden when there is nothing to save */
export const saveButtonLabel = (isSaved: boolean) => (isSaved ? 'Save changes' : 'Save word');
