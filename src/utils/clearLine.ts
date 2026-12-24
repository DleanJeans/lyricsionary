// Empties one line's text but keeps the line itself.
export function clearLineAt(lines: string[], i: number): string[] {
  if (i < 0 || i >= lines.length) return lines;
  return lines.map((l, j) => (j === i ? '' : l));
}
