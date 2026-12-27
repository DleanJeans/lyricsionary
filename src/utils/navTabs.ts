/** The tabs (LYR-494): Library (four routes under one header), Learn (with the reader inside it), Words, Web, and Editor under Library */

export const LIBRARY_ROUTES = ['Library', 'Songs', 'Books', 'Snippets'] as const;
export type LibraryRoute = (typeof LIBRARY_ROUTES)[number];
export type LibraryFilter = 'all' | 'songs' | 'books' | 'snippets';
export const LIBRARY_FILTERS: { key: LibraryFilter; label: string; route: LibraryRoute }[] = [
  { key: 'all', label: 'All', route: 'Library' },
  { key: 'songs', label: 'Songs', route: 'Songs' },
  { key: 'books', label: 'Books', route: 'Books' },
  { key: 'snippets', label: 'Snippets', route: 'Snippets' },
];
export const isLibraryFilter = (value: unknown): value is LibraryFilter => LIBRARY_FILTERS.some((f) => f.key === value);
export const libraryRouteOf = (filter: LibraryFilter): LibraryRoute => LIBRARY_FILTERS.find((f) => f.key === filter)!.route;
export const isLibraryRoute = (name: string | undefined) => (LIBRARY_ROUTES as readonly string[]).includes(name ?? '');

/** The bar's items in order. A phone opens Web from Add, the Editor and Word Editor, not from the bar (LYR-566); its route is only there in the app */
const PHONE_TABS = ['Library', 'Learn', 'Words'];
const SIDEBAR_TABS = ['Learn', 'Words', 'Library', 'Editor', 'Web'];
export const tabsOf = (wide: boolean) => (wide ? SIDEBAR_TABS : PHONE_TABS);
/** Drawn indented under the item it belongs to in the sidebar */
export const SIDEBAR_CHILDREN = ['Editor'];

/** The bar item that lights up while `current` shows */
export function litTab(current: string, wide: boolean): string {
  if (isLibraryRoute(current) || ((current === 'Editor' || current === 'Web') && !wide)) return 'Library';
  return current === 'Read' ? 'Learn' : current;
}

/** Pills stretch across phones; on wide web they're only as wide as their names (LYR-251) */
export const pillsFill = (os: string, wide: boolean) => !(os === 'web' && wide);
