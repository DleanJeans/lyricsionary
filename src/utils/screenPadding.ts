import { SCREEN_PADDING } from './sheetInset';

/** Left padding of a screen: the sidebar's width on wide screens, unless the sidebar is hidden */
export function screenPaddingLeft(s: { isWide: boolean; sidebarWidth: number; noPadding?: boolean; sidebarHidden?: boolean }): number {
  const pad = s.noPadding ? 0 : SCREEN_PADDING;
  return s.isWide && !s.sidebarHidden ? s.sidebarWidth + pad : pad;
}
