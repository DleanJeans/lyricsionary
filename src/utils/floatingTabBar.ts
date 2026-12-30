// The iPhone's floating tab bar (LYR-527): a pill over the screens instead of a bar docked under them

export const FLOATING_BAR_HEIGHT = 58;
export const FLOATING_BAR_SIDE = 20;

/** Where the pill sits above the screen's edge: partly over the home indicator's space, as iOS's own bar does */
export const floatingBarBottom = (insetBottom: number) => Math.max(insetBottom - 13, 12);

export const hasFloatingTabBar = (os: string, wide: boolean) => os === 'ios' && !wide;

/** How far up from the screen's edge the pill reaches; 0 where the bar is docked or a sidebar */
export const floatingBarSpace = (os: string, wide: boolean, insetBottom: number) =>
  hasFloatingTabBar(os, wide) ? floatingBarBottom(insetBottom) + FLOATING_BAR_HEIGHT : 0;

/** Screens with their own back button: the phone's tab bar doesn't show on them */
export const BARLESS_ROUTES = ['WordLookup', 'Settings', 'ReviewHistory', 'Changelog'];

/** Their lists run on behind the pill and leave room at the end; every other screen stops above it */
export const FLOWS_UNDER_BAR = ['Library', 'Songs', 'Books', 'Snippets', 'Words'];
