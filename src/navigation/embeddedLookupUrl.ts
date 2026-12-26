import { useEmbeddedLookup } from './embeddedLookup';
import { wordPath, wordParamsLanguage } from './wordUrl';

/**
 * Web: a Word Details panel (beside Learn's lyrics or Words' list) is not a screen, so the navigation
 * state doesn't change when it opens. Keep the address in step by hand: /word/<word>?lang=<language>
 * while it is open, and the screen's own address again once it closes. Reloading /word/<word> on a wide
 * layout opens Words with that word in the panel (see WordLookupScreen), so a panel beside a song or a book
 * also notes its screen's address, for restoreLookupScreenPath to reload that screen instead (LYR-367).
 */
const BEHIND_KEY = 'lyricsionary_lookup_behind';

/**
 * Web, before anything reads the address: a reload (an update, or the browser's own) with a panel open comes
 * back to the song or book it was beside, not to Words. A word link opened anywhere else stays a word link
 */
export function restoreLookupScreenPath(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const raw = window.sessionStorage.getItem(BEHIND_KEY);
    if (!raw) return;
    window.sessionStorage.removeItem(BEHIND_KEY);
    const { word, screen } = JSON.parse(raw);
    if (word === window.location.pathname + window.location.search) window.history.replaceState(window.history.state, '', screen);
  } catch {}
}

/** Notes the screen behind the word in the address. Words is left alone: its reload opens the word again */
function noteScreenBehind(word?: string, screen?: string) {
  try {
    if (word && screen?.startsWith('/') && !/^\/words?(\/|\?|$)/.test(screen)) window.sessionStorage.setItem(BEHIND_KEY, JSON.stringify({ word, screen }));
    else window.sessionStorage.removeItem(BEHIND_KEY);
  } catch {}
}

export function startEmbeddedLookupUrlSync(
  currentScreenPath: () => string | undefined,
  languageOfSavedWord: (id: string) => string | undefined,
): () => void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return () => {};
  return useEmbeddedLookup.subscribe((state, prev) => {
    if (state.params === prev.params) return;
    const params = state.params;
    let path: string | undefined;
    if (params?.word?.trim()) {
      path = wordPath(params.word, wordParamsLanguage(params, languageOfSavedWord));
      noteScreenBehind(path, currentScreenPath());
    } else {
      noteScreenBehind();
      if (prev.params) path = currentScreenPath();
    }
    if (path && path !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, '', path);
  });
}
