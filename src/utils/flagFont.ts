// Chrome on Windows/Linux has no flag emoji glyphs, so 🇩🇪 shows as "DE".
// On web, load a flag-only font (Twemoji Country Flags) and put it after the
// app font so flags render as flags. Other glyphs are untouched (unicode-range).
export const FLAG_FONT = 'Twemoji Country Flags';
const FLAG_FONT_URL =
  'https://cdn.jsdelivr.net/npm/country-flag-emoji-polyfill@0.1/dist/TwemojiCountryFlags.woff2';
const FLAG_RANGE = 'U+1F1E6-1F1FF, U+1F3F4, U+E0062-E007F';

export function withFlagFont(family: string | undefined): string {
  const base = family ?? 'GoogleSans';
  return base.includes(FLAG_FONT) ? base : `${base}, "${FLAG_FONT}"`;
}

export function flagFontCss(): string {
  return `@font-face{font-family:"${FLAG_FONT}";unicode-range:${FLAG_RANGE};src:url("${FLAG_FONT_URL}") format("woff2");font-display:swap}`;
}

let injected = false;
export function injectFlagFont(): void {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const style = document.createElement('style');
  style.textContent = flagFontCss();
  document.head.appendChild(style);
}
