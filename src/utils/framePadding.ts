/** How far a selected word's frame stands off the word (LYR-463), a setting of both Display Settings */
export const FRAME_PADDING_MIN = 0;
export const FRAME_PADDING_MAX = 8;
export const FRAME_PADDING_DEFAULT = 5;
export const clampFramePadding = (value: number) =>
  Number.isFinite(value) ? Math.max(FRAME_PADDING_MIN, Math.min(FRAME_PADDING_MAX, Math.round(value))) : FRAME_PADDING_DEFAULT;
