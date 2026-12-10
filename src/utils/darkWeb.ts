// Dark mode for the embedded browser: Google pages are white, which flashes
// against the dark app. Android's WebView can darken them (forceDarkOn);
// everything else keeps its own look (Wiktionary has its own night script).
export const WEBVIEW_DARK_BACKGROUND = '#0F0F1A';

const GOOGLE_HOST = /^(?:[\w-]+\.)*google\.(?:com?\.[a-z]{2}|[a-z]{2,3})$/i;

export function isGoogleUrl(uri?: string | null): boolean {
  if (!uri) return false;
  try {
    return GOOGLE_HOST.test(new URL(uri).hostname);
  } catch {
    return false;
  }
}

// Fallback when Google still loads white (WebView didn't report a dark scheme):
// invert the page, then flip pictures back. Runs before every page load and
// only acts on Google hosts, so redirects and later navigation are covered.
export const GOOGLE_DARK_JS = `(function(){try{
if(!/(^|\\.)google\\.[a-z.]+$/i.test(location.hostname))return;
if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)return;
var s=document.createElement('style');
s.textContent='html{background:#f0f0e5!important;filter:invert(1) hue-rotate(180deg)}img,video,canvas,picture{filter:invert(1) hue-rotate(180deg)}';
(document.head||document.documentElement).appendChild(s);
}catch(e){}})();true;`;

// The web iframe is cross-origin, so only the app-side backdrop can be dark there.
export function darkWebViewProps(uri?: string | null) {
  return {
    backgroundColor: WEBVIEW_DARK_BACKGROUND,
    forceDarkOn: isGoogleUrl(uri),
    injectedJavaScriptBeforeContentLoaded: GOOGLE_DARK_JS,
  };
}

const WIKTIONARY_HOST = /^(?:[\w-]+\.)*wiktionary\.org$/i;

export function isWiktionaryUrl(uri?: string | null): boolean {
  if (!uri) return false;
  try {
    return WIKTIONARY_HOST.test(new URL(uri).hostname);
  } catch {
    return false;
  }
}

// Wiktionary's ?minervanightmode=1 is gone and its night theme lives in a cookie the web app's
// cross-origin iframe can't set, so the iframe itself is inverted from outside (pictures flipped
// back isn't possible from here, but they stay readable).
export function webFrameDarkFilter(uri?: string | null): string | undefined {
  return isWiktionaryUrl(uri) ? 'invert(0.92) hue-rotate(180deg)' : undefined;
}
