export const APP_TITLE = 'Lyricsionary';

// "WordLookup" -> "Word Lookup"
export function spacedRouteName(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
}

// Web browser tab title: the screen (or the looked-up word) followed by the app name
export function formatDocumentTitle(
  options: { title?: string } | undefined,
  route?: { name: string; params?: any },
): string {
  let title = options?.title;
  if (!title && route) {
    const word = route.name === 'WordLookup' ? route.params?.word : undefined;
    title = typeof word === 'string' && word.trim() ? word.trim() : spacedRouteName(route.name);
  }
  return title ? `${title} | ${APP_TITLE}` : APP_TITLE;
}
