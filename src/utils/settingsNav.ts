/** The tabs Settings can go back to; Look Up and Settings itself aren't among them */
export const SETTINGS_RETURN_TABS = ['Editor', 'Web', 'Learn', 'Songs', 'Words', 'BookLearn'] as const;

/** Where Settings' back arrow goes: the tab it was opened from, else Learn (where the app opens) */
export function settingsBackTarget(from: string | undefined): string {
  return from && (SETTINGS_RETURN_TABS as readonly string[]).includes(from) ? from : 'Learn';
}
