// Chrome on Windows/Linux has no flag emoji glyphs, so 🇩🇪 shows as "DE".
// On web, load a flag-only font (Twemoji Country Flags) and put it after the
// app font so flags render as flags. Other glyphs are untouched (unicode-range).
export const FLAG_FONT = 'Twemoji Country Flags';
const FLAG_FONT_URL =
  'https://cdn.jsdelivr.net/npm/country-flag-emoji-polyfill@0.1/dist/TwemojiCountryFlags.woff2';
const FLAG_RANGE = 'U+1F1E6-1F1FF, U+1F3F4, U+E0062-E007F';

// GoogleSans has no IPA extensions or combining marks (ˈ, t͡ʃ tie bar), and the
// browser's own fallback can be missing them too, so they show as boxes. Ship a
// small IPA subset of Noto Sans and use it only for those code points.
export const IPA_FONT = 'IPA Fallback';
const IPA_RANGE = 'U+0250-02FF, U+0300-036F, U+1D00-1DFF, U+2070-209F';

export function withFlagFont(family: string | undefined): string {
  const base = family ?? 'GoogleSans';
  return base.includes(FLAG_FONT) ? base : `${base}, "${IPA_FONT}", "${FLAG_FONT}"`;
}

export function ipaFontCss(url: string | undefined): string {
  if (!url) return '';
  return `@font-face{font-family:"${IPA_FONT}";unicode-range:${IPA_RANGE};src:url("${url}") format("truetype");font-display:swap}`;
}

export function flagFontCss(): string {
  return `@font-face{font-family:"${FLAG_FONT}";unicode-range:${FLAG_RANGE};src:url("${FLAG_FONT_URL}") format("woff2");font-display:swap}`;
}

let injected = false;
export function injectFlagFont(ipaFontUrl?: string): void {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const style = document.createElement('style');
  style.textContent = flagFontCss() + ipaFontCss(ipaFontUrl) + scrollbarCss() + noFocusOutlineCss();
  document.head.appendChild(style);
}

/** Scrollbars in the app's colors (web) */
export function scrollbarCss(): string {
  return 'html{scrollbar-color:#2D2D44 transparent;scrollbar-width:thin}' +
    '*::-webkit-scrollbar{width:10px;height:10px}' +
    '*::-webkit-scrollbar-track{background:transparent}' +
    '*::-webkit-scrollbar-thumb{background:#2D2D44;border-radius:6px;border:2px solid transparent;background-clip:content-box}' +
    '*::-webkit-scrollbar-thumb:hover{background:#6C5CE7;background-clip:content-box}' +
    '*::-webkit-scrollbar-corner{background:transparent}';
}

/** No browser focus outline on text inputs (web); caret stays visible */
export function noFocusOutlineCss(): string {
  return 'input:focus,textarea:focus,input:focus-visible,textarea:focus-visible{outline:none!important;outline-width:0!important}';
}
