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

/**
 * The reader showing a look from a saved context is just /read: a reload opens the current book at its reading place,
 * not the sentence looked at
 */
export function peekPathFromState(state: StateLike): string | undefined {
  let current: StateLike | undefined = state;
  while (current) {
    const route: StateLike['routes'][number] | undefined = current.routes[current.index ?? 0];
    if (!route) return undefined;
    if (route.name === 'Read') return route.params?.peek ? '/read' : undefined;
    current = route.state;
  }
  return undefined;
}

/** Whether a web path is a Word Details page, /word/<word> (not /words) */
export function isWordPath(pathname: string): boolean {
  return /^\/word\/[^/]+/.test(pathname);
}

/** URL-friendly text: lowercase letters and numbers of any script, accents dropped, separated by dashes */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Web address of a song open in Learn: /learn/<song id>/<artist>-<song name>. The id is what finds the
 * song again on a reload (names can repeat); the names are there to read. fillIn is the only other
 * param kept, as ?fillIn=true.
 */
export function songPath(song: { id: string; songName?: string; artistName?: string } | undefined, songId: string, fillIn?: boolean): string {
  const slug = song ? slugify(`${song.artistName ?? ''} ${song.songName ?? ''}`) : '';
  return `/learn/${encodeURIComponent(songId)}${slug ? `/${encodeURIComponent(slug)}` : ''}${fillIn ? '?fillIn=true' : ''}`;
}

/** The path for the Learn route with a song that is open in a navigation state, or undefined */
export function songPathFromState(
  state: StateLike,
  songById: (id: string) => { id: string; songName?: string; artistName?: string } | undefined,
): string | undefined {
  let current: StateLike | undefined = state;
  while (current) {
    const route: StateLike['routes'][number] | undefined = current.routes[current.index ?? 0];
    if (!route) return undefined;
    if (route.name === 'Learn') {
      // A song the review opened by itself (the launch review's quizzes) keeps the address at /learn, so a
      // reload starts the review again instead of opening that song (LYR-16)
      if (route.params?.byReview) return '/learn';
      const id = route.params?.songId;
      return typeof id === 'string' && id ? songPath(songById(id), id, route.params?.fillIn === true) : undefined;
    }
    current = route.state;
  }
  return undefined;
}

/**
 * The params Learn's route needs so the web address (and a restart) says what's on screen (LYR-367): a song
 * being read is /learn/<id>, a review's quiz is /learn. Null when they already do. A song opened only to hold
 * the screen for a review (placeholder) isn't one being read
 */
export function learnAddressParams(
  params: { songId?: string; byReview?: boolean } | undefined,
  { quizShown, songId, placeholder }: { quizShown: boolean; songId?: string; placeholder?: string | null },
): { songId?: string; byReview: boolean } | null {
  if (quizShown) return params?.byReview ? null : { byReview: true };
  if (!songId || songId === placeholder) return null;
  return params?.songId === songId && !params.byReview ? null : { songId, byReview: false };
}

/** Whether a web path is a song open in Learn, /learn/<id>/... (not the bare /learn) */
export function isSongPath(pathname: string): boolean {
  return /^\/learn\/[^/]+/.test(pathname);
}

/** Whether a reload at this web path starts the launch review: only the home page and bare /learn do */
export function startsLaunchReview(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '');
  return path === '' || path === '/learn';
}
