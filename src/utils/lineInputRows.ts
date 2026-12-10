// Editor line inputs are multiline. On Android, numberOfLines becomes maxLines,
// so a fixed 1 clips wrapped text. Only web (which autogrows) gets a row hint.
export function lineInputRows(os: string): number | undefined {
  return os === 'web' ? 1 : undefined;
}
