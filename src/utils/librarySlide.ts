import { isLibraryRoute, LIBRARY_ROUTES, type LibraryRoute } from './navTabs';

export interface LibrarySlide {
  /** The list left and the one picked */
  from: LibraryRoute;
  to: LibraryRoute;
  /** Their route keys */
  fromKey: string;
  toKey: string;
}

type Route = { key: string; name: string };

/** What slides when the shown tab changes from `from` to `to`: two of the Library's lists, else nothing */
export function librarySlideBetween(from: Route, to: Route): LibrarySlide | null {
  if (from.key === to.key || !isLibraryRoute(from.name) || !isLibraryRoute(to.name)) return null;
  return { from: from.name as LibraryRoute, to: to.name as LibraryRoute, fromKey: from.key, toKey: to.key };
}

/** A list's place in the row of pills */
export const libraryPlace = (route: LibraryRoute) => LIBRARY_ROUTES.indexOf(route);

/**
 * The picked list is drawn over the one left, see-through so both show. The one left stays opaque to cover the hidden
 * tabs behind it, except on Android, where those are see-through and the order of the two isn't ours to set
 */
export const librarySeeThrough = (slide: LibrarySlide | null, route: string, os: string) =>
  !!slide && (route === slide.to || (os === 'android' && route === slide.from));
