// Editor line inputs are multiline. On Android, numberOfLines becomes maxLines,
// so a fixed 1 clips wrapped text. Only web (which autogrows) gets a row hint.
export function lineInputRows(os: string): number | undefined {
  return os === 'web' ? 1 : undefined;
}

// An empty original line has nothing to show above the input, so skip its row.
export function showReferenceRow(refLine: string | undefined): boolean {
  return !!refLine && refLine.trim().length > 0;
}
