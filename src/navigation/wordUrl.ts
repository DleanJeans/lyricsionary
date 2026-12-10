/**
 * Web address of a Word Details page: /word/enchaines, or /word/enchaines?lang=French when the word's
 * language is known. The saved word's id stays out of the address: the page finds the saved entry again
 * from the word and its language (the same pair a saved word is unique by), so a reload or a shared
 * link lands on the same word without a database id.
 */
type StateLike = { index?: number; routes: { name: string; params?: any; state?: StateLike }[] };

export function wordPath(word: string, language?: string): string {
  const path = `/word/${encodeURIComponent(word.trim())}`;
  return language ? `${path}?lang=${encodeURIComponent(language)}` : path;
}

/** The language of a Word Details page's params: the saved word's, else the first song language */
export function wordParamsLanguage(
  params: { wordId?: string; lang?: string; originalLanguages?: string[] } | undefined,
  languageOfSavedWord: (id: string) => string | undefined,
): string | undefined {
  return (params?.wordId ? languageOfSavedWord(params.wordId) : undefined) ?? params?.originalLanguages?.[0] ?? params?.lang;
}

/** The path for the Word Details route that is open in a navigation state, or undefined if another screen is */
export function wordPathFromState(state: StateLike, languageOfSavedWord: (id: string) => string | undefined): string | undefined {
  let current: StateLike | undefined = state;
  while (current) {
    const route: StateLike['routes'][number] | undefined = current.routes[current.index ?? 0];
    if (!route) return undefined;
    if (route.name === 'WordLookup') {
      const word = route.params?.word;
      if (typeof word !== 'string' || !word.trim()) return undefined;
      return wordPath(word, wordParamsLanguage(route.params, languageOfSavedWord));
    }
    current = route.state;
  }
  return undefined;
}

/** Whether a web path is a Word Details page, /word/<word> (not /words) */
export function isWordPath(pathname: string): boolean {
  return /^\/word\/[^/]+/.test(pathname);
}
