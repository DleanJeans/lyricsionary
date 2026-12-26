/** Words on wide web: one table row per word. Widths of its columns, in order:
 * word + IPA, score, meaning, lyric line (flex), song (flex), next quiz. The line and the song share the free width, so song and
 * artist names have room; whatever still doesn't fit wraps. Without lyric lines the meaning takes the rest. */
export interface WordsTableColumns {
  word: number;
  score: number;
  meaning: number | 'flex';
  line: 'flex' | null;
  song: 'flex' | null;
  due: number;
}

export function wordsTableColumns(showLyricLine: boolean): WordsTableColumns {
  return showLyricLine
    ? { word: 240, score: 64, meaning: 210, line: 'flex', song: 'flex', due: 84 }
    : { word: 240, score: 64, meaning: 'flex', line: null, song: null, due: 84 };
}

/** Whether Saved words fit as table rows: the fixed columns need this much, else they draw as cards rather than clip */
export function wordsTableFits(listWidth: number, showLyricLine: boolean): boolean {
  return listWidth >= (showLyricLine ? 960 : 600);
}

/** Words delete by swiping a card open, except in web's table rows, which have a trash button instead */
export function usesSwipeDelete(tableRow: boolean, os: string): boolean {
  return !(tableRow && os === 'web');
}

/** Width of the slot holding an Unsaved row's Mark 100% and Ignore buttons (two 30px buttons and their gap), kept even while hidden */
export const ROW_ACTIONS_SLOT_WIDTH = 64;
