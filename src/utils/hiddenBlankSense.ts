/** The empty "Not from a song" context a word opened without a line starts with: not shown until it's used (LYR-145) */
export const isHiddenBlank = (block: { blank?: boolean; context: string; definition: string }) =>
  !!block.blank && !block.context.trim() && !block.definition.trim();
