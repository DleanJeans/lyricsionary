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

// The web iframe is cross-origin, so only the app-side backdrop can be dark there.
export function darkWebViewProps(uri?: string | null) {
  return {
    backgroundColor: WEBVIEW_DARK_BACKGROUND,
    forceDarkOn: isGoogleUrl(uri),
  };
}
