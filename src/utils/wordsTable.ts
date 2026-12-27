/** How a row shows the word's skill % (LYR-437): a column per skill, or two by two when the list is narrower */
export type TableSkills = 'columns' | 'block';

/** Width of the four skill columns together, and of the two by two block */
export const SKILLS_WIDTH: Record<TableSkills, number> = { columns: 248, block: 112 };

/** Words on wide web: one table row per word. Widths of its columns, in order:
 * word + IPA, CEFR level, score, skills, meaning, lyric line (flex), song (flex), next quiz. The line and the song share the free width, so
 * song and artist names have room; whatever still doesn't fit wraps. Without lyric lines the meaning takes the rest. */
export interface WordsTableColumns {
  word: number;
  /** The CEFR level pill, in a thin column of its own (LYR-532) */
  level: number;
  score: number;
  /** Null off the web, whose rows have no skills */
  skills: TableSkills | null;
  meaning: number | 'flex';
  line: 'flex' | null;
  /** 'under': below the lyric line, in its column */
  song: 'flex' | 'under' | null;
  due: number;
}

export function wordsTableColumns(showLyricLine: boolean, skills: TableSkills | null = null): WordsTableColumns {
  const block = skills === 'block';
  // Narrower than it was by about the level column, whose pill used to sit in it
  const word = block ? 170 : 210;
  const level = 34;
  return showLyricLine
    ? { word, level, score: 64, skills, meaning: block ? 160 : 210, line: 'flex', song: block ? 'under' : 'flex', due: 84 }
    : { word, level, score: 64, skills, meaning: 'flex', line: null, song: null, due: 84 };
}

/** Whether Saved words fit as table rows: the fixed columns need this much, else they draw as cards rather than clip */
export function wordsTableFits(listWidth: number, showLyricLine: boolean, web = false): boolean {
  return listWidth >= (showLyricLine ? 960 : web ? 740 : 600);
}

/** Which skills layout the table has room for: the four columns, else the two by two block */
export function tableSkillsFor(listWidth: number, showLyricLine: boolean): TableSkills {
  return listWidth >= (showLyricLine ? 1360 : 1000) ? 'columns' : 'block';
}

/** Words delete by swiping a card open, except in web's table rows, which have a trash button instead */
export function usesSwipeDelete(tableRow: boolean, os: string): boolean {
  return !(tableRow && os === 'web');
}

/** Width of the slot holding an Unsaved row's Mark 100% and Ignore buttons (two 30px buttons and their gap), kept even while hidden */
export const ROW_ACTIONS_SLOT_WIDTH = 64;
