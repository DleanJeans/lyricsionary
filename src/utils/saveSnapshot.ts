/**
 * What Word Details' form held when Save word was pressed. Right after a save the form counts as saved
 * until something in it changes again, whatever shape the stored word has taken (the store fills in parts
 * of speech and cleans contexts), so the button always goes to "Saved".
 */
export interface SaveFormState {
  language: string;
  pronunciation: string;
  pronunciationPT: string;
  note: string;
  senses: {
    context?: string; emoji?: string; ipa?: string; definition?: string; songId?: string;
    occurrence?: number; partOfSpeech?: string; definitionAt?: number; hideAbove?: boolean; ownerId?: string;
  }[];
}

export function saveSnapshotKey(form: SaveFormState): string {
  const senses = form.senses
    .filter((s) => s.context || s.emoji || s.ipa || s.definition)
    .map((s) => [s.context || '', s.emoji || '', s.ipa || '', s.definition || '', s.songId || '', s.occurrence || 1, s.partOfSpeech || '', s.definitionAt ?? '', s.hideAbove ? 1 : '', s.ownerId || ''].join('|'))
    .sort();
  return JSON.stringify([form.language, form.pronunciation, form.pronunciationPT, form.note.trim(), senses]);
}
