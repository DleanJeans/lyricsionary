import { SIDEBAR_SWIPE_DISTANCE, SIDEBAR_SWIPE_EDGE } from '../utils/sidebarSwipe';

/**
 * The navigator tree is the same on phone and wide layouts: a drawer around the tabs. Only the drawer's
 * options change at the breakpoint, so resizing a browser window across it keeps the open tab and every
 * screen's state (an ongoing review, Write) instead of building a new tree.
 */

/** The phone drawer's options; on wide layouts the drawer is out of the way (the tabs show their own sidebar) */
export function drawerScreenOptions(isWide: boolean) {
  return {
    headerShown: false,
    drawerType: 'front' as const,
    drawerPosition: 'right' as const,
    drawerStyle: { width: isWide ? 0 : 280 },
    swipeEnabled: !isWide,
    swipeEdgeWidth: SIDEBAR_SWIPE_EDGE,
    swipeMinDistance: SIDEBAR_SWIPE_DISTANCE,
    // The overlay is always mounted (even when closed) and accessibility apps
    // read its default "Close drawer" label on every tap; keep it blank.
    overlayAccessibilityLabel: '',
  };
}

/** URL paths of the tabs, under the drawer's one screen, so the web address is /learn rather than /Tabs/learn */
export const linkingConfig = {
  screens: {
    Tabs: {
      path: '',
      screens: {
        Editor: 'editor/:songId?',
        Web: 'web',
        // /learn/<song id>/<artist>-<song name>: the names are only for reading
        Learn: { path: 'learn/:songId?/:slug?', parse: { fillIn: (value: string) => value === 'true' } },
        Library: 'library',
        Songs: 'songs',
        Books: 'books',
        Snippets: 'snippets',
        Read: 'read/:bookId?',
        Words: 'words',
        WordLookup: 'word/:word',
        ReviewHistory: 'reviews/:id?',
        Changelog: 'changelog',
      },
    },
  },
};
