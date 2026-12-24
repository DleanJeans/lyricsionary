import { screenPaddingLeft } from '../src/utils/screenPadding';
import { SCREEN_PADDING } from '../src/utils/sheetInset';

// LYR-244: hiding the menus on Read gives the sidebar's room back
describe('screenPaddingLeft', () => {
  it('keeps the sidebar room on wide screens', () => {
    expect(screenPaddingLeft({ isWide: true, sidebarWidth: 240 })).toBe(240 + SCREEN_PADDING);
  });
  it('gives the room back when the sidebar is hidden', () => {
    expect(screenPaddingLeft({ isWide: true, sidebarWidth: 240, sidebarHidden: true })).toBe(SCREEN_PADDING);
  });
  it('is unchanged on phones', () => {
    expect(screenPaddingLeft({ isWide: false, sidebarWidth: 240 })).toBe(SCREEN_PADDING);
  });
});
