/** The icon on Learn's Song | Quiz | Write switch: a Song tab switched off by a review shows a lock (LYR-275) */
export function learnModeIcon<I extends string>(mode: string, icon: I, disabled: boolean, noSongOpen: boolean): I | 'lock-closed-outline' {
  return mode === 'song' && disabled && !noSongOpen ? 'lock-closed-outline' : icon;
}
