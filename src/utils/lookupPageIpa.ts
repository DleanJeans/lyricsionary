import type { WiktionaryPronunciation } from './wiktionary';

interface Options {
  /** IPA read off the open page (Wiktionary tab or Google) by the phone's WebView */
  scraped: string[];
  /** Whether the open tab's IPA is shown (the Wiktionary tab, a Google IPA search, a number) */
  pageShown: boolean;
  /** The word's Wiktionary pronunciation from the API */
  api: WiktionaryPronunciation;
  /** The web app can't read the cross-origin iframe, so it uses the API's IPA instead */
  isWeb: boolean;
}

/** The IPA Look Up offers from the page: what the WebView read, or on web the Wiktionary API's own */
export function lookupPageIpa({ scraped, pageShown, api, isWeb }: Options): string[] {
  if (pageShown && scraped.length > 0) return scraped;
  // A guess put together from other words (derivedFrom) is shown as a guess, not as the page's IPA
  // IPA from the language's own Wiktionary isn't on the English tab, so the phone takes it from here too
  if ((isWeb || api.native) && !api.derivedFrom && api.ipa.length > 0) return api.ipa;
  return pageShown ? scraped : [];
}
