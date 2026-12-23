import type { AppMode } from '../types';

/**
 * Songs mode and Books mode (LYR-187): which tabs each shows, and the tab that takes another's place when the
 * mode switches, e.g. Songs becomes Books and Learn becomes the reader
 */

const SONGS_ONLY = ['Editor', 'Learn', 'Songs'];
const BOOKS_ONLY = ['Books', 'BookLearn', 'Read'];
/** Screens of Books mode, which an update reload brings back without a song: the book opens as the one read last */
export const BOOK_SCREENS = BOOKS_ONLY;
const COUNTERPARTS: Record<string, string> = { Songs: 'Books', Books: 'Songs', Learn: 'Read', Read: 'Learn', BookLearn: 'Learn', Editor: 'Books' };

/** Whether a tab shows in the tab bar and sidebar in a mode */
export function tabInMode(name: string, mode: AppMode): boolean {
  if (mode === 'books') return !SONGS_ONLY.includes(name);
  return !BOOKS_ONLY.includes(name);
}

/** The tab to show after switching to `mode` from `name`, or undefined when `name` shows in both modes */
export function counterpartTab(name: string, mode: AppMode): string | undefined {
  return tabInMode(name, mode) ? undefined : COUNTERPARTS[name];
}

/** The mode a tab belongs to, when it belongs to only one */
export function modeOfTab(name: string): AppMode | undefined {
  if (SONGS_ONLY.includes(name)) return 'songs';
  if (BOOKS_ONLY.includes(name)) return 'books';
  return undefined;
}

/** Whether a reload at this web path stays on its screen whatever mode was saved: the address is the user's choice */
export function webAddressKeepsTab(pathname: string | undefined): boolean {
  if (pathname === undefined) return false;
  return /^\/(read|books|book-learn|songs|editor|learn\/[^/]+)(\/|$)/.test(pathname.replace(/\/+$/, '') + '/');
}

/** The app left in Books mode opens in the reader, so the launch review (which opens Learn) doesn't start (LYR-223) */
export function startsInBooksMode(mode: AppMode): boolean {
  return mode === 'books';
}

/** Songs | Books stretches across phones; on wide web it's only as wide as its two names (LYR-251) */
export function modeSwitchFills(os: string, wide: boolean): boolean {
  return !(os === 'web' && wide);
}

/**
 * Wide web lists every screen in the sidebar (LYR-295): no Songs | Books switch on Songs and Books; one Learn,
 * whose Review picks Songs' or Books' words
 */
export function sidebarShowsAllScreens(os: string, wide: boolean): boolean {
  return os === 'web' && wide;
}

/** Whether the sidebar lists a tab: with every screen listed, Books' Learn is reached through Learn */
export function tabInSidebar(name: string, mode: AppMode, allScreens: boolean): boolean {
  return allScreens ? name !== 'BookLearn' : tabInMode(name, mode);
}

/** Screens drawn indented under the one they belong to when every screen is listed */
export const SIDEBAR_CHILDREN = ['Editor', 'Read'];
