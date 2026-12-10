import { useEmbeddedLookup } from './embeddedLookup';
import { wordPath, wordParamsLanguage } from './wordUrl';

/**
 * Web: a Word Details panel (beside Learn's lyrics or Words' list) is not a screen, so the navigation
 * state doesn't change when it opens. Keep the address in step by hand: /word/<word>?lang=<language>
 * while it is open, and the screen's own address again once it closes. Reloading /word/<word> on a wide
 * layout opens Words with that word in the panel (see WordLookupScreen).
 */
export function startEmbeddedLookupUrlSync(
  currentScreenPath: () => string | undefined,
  languageOfSavedWord: (id: string) => string | undefined,
): () => void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return () => {};
  return useEmbeddedLookup.subscribe((state, prev) => {
    if (state.params === prev.params) return;
    const params = state.params;
    let path: string | undefined;
    if (params?.word?.trim()) path = wordPath(params.word, wordParamsLanguage(params, languageOfSavedWord));
    else if (prev.params) path = currentScreenPath();
    if (path && path !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, '', path);
  });
}
