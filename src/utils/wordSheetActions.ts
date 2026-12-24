// What the sheet a held Words › Top / Unsaved row opens offers (LYR-149)
export type WordSheetAction = 'mark100' | 'ignore' | 'unignore';

/** Mark 100% unless the word is there already, then Ignore (or Unignore when it's ignored) */
export function wordSheetActions({ known, ignored }: { known: boolean; ignored: boolean }): WordSheetAction[] {
  return [...(known ? [] : ['mark100' as const]), ignored ? 'unignore' : 'ignore'];
}
