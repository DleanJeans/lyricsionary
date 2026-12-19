// Lyrics are stored as one string per column; the wide Editor lines the columns up by row number.

/** Rows needed to show every column: the longest one decides */
export function columnRowCount(columns: string[]): number {
  return Math.max(1, ...columns.map((c) => c.split('\n').length));
}

export interface CellEdit {
  lyrics: string;
  /** Row to put the caret in afterwards, when the edit moved it */
  focusRow?: number;
  cursor?: number;
}

/** A cell was typed in: set the row, or split it where the text now holds a line break. Short columns are padded first. */
export function editCell(lyrics: string, row: number, text: string): CellEdit {
  const lines = lyrics.split('\n');
  while (lines.length <= row) lines.push('');
  if (text.includes('\n')) {
    const parts = text.split('\n');
    lines.splice(row, 1, ...parts);
    const last = parts.length - 1;
    // One Enter keeps the caret before the text that moved down; a multi-line paste ends after the pasted text
    return { lyrics: lines.join('\n'), focusRow: row + last, cursor: parts.length === 2 ? 0 : parts[last].length };
  }
  lines[row] = text;
  return { lyrics: lines.join('\n') };
}

/** Backspace at the start of a row joins it onto the row above. Row 0 has nothing above. */
export function mergeCellUp(lyrics: string, row: number): CellEdit | null {
  const lines = lyrics.split('\n');
  if (row <= 0 || row >= lines.length) return null;
  const cursor = lines[row - 1].length;
  lines.splice(row - 1, 2, lines[row - 1] + lines[row]);
  return { lyrics: lines.join('\n'), focusRow: row - 1, cursor };
}
