// Flags are drawn by the app's own color font (assets/fonts/Flags.ttf, made by scripts/flag-font.py:
// circle flags, LYR-657), so they look the same on Android, iOS and web; Chrome on Windows has none
// of its own. On web it's after the app font in the stack. Android draws a flag emoji with the
// system's emoji font even in a span of the flag font, so on phones Text swaps each flag for the
// font's private code point of it.
export const FLAG_FONT = 'Lyricsionary Flags';

/** A flag emoji: two regional letters, or a black flag spelled out with tags (Wales) */
const FLAG = /(\p{Regional_Indicator}{2}|\u{1F3F4}[\u{E0061}-\u{E007A}]+\u{E007F})/u;

/** The text cut at its flags, each flag on its own at an odd place: ['', '🇫🇷', ' French']; null without one */
export function splitFlags(text: string): string[] | null {
  // Tried first on the flags' first UTF-16 half: nearly every text has neither
  if (text.indexOf('\uD83C') < 0) return null;
  const parts = text.split(new RegExp(FLAG, 'gu'));
  return parts.length > 1 ? parts : null;
}

/** The flag font's own code point for a flag emoji, as scripts/flag-font.py numbers them */
export function phoneFlag(flag: string): string {
  const points = [...flag].map((c) => c.codePointAt(0)!);
  if (points[0] === 0x1f3f4) {
    // Spelled out in tag letters: gbeng, gbsct or gbwls
    const tags = points.slice(1, -1).map((p) => String.fromCharCode(p - 0xe0000)).join('');
    const at = ['gbeng', 'gbsct', 'gbwls'].indexOf(tags);
    return at < 0 ? flag : String.fromCharCode(0xe000 + 26 * 26 + at);
  }
  return String.fromCharCode(0xe000 + (points[0] - 0x1f1e6) * 26 + points[1] - 0x1f1e6);
}

// GoogleSans has no IPA extensions or combining marks (ˈ, t͡ʃ tie bar), and the
// browser's own fallback can be missing them too, so they show as boxes. Ship a
// small IPA subset of Noto Sans (registered in App.tsx) after the app font in the stack,
// so it only supplies glyphs GoogleSans lacks.
export const IPA_FONT = 'IPA Fallback';

export function withFlagFont(family: string | undefined): string {
  const base = family ?? 'GoogleSans';
  return base.includes(FLAG_FONT) ? base : `${base}, "${IPA_FONT}", "${FLAG_FONT}"`;
}

let injected = false;
export function injectFlagFont(): void {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const style = document.createElement('style');
  style.textContent = scrollbarCss() + noFocusOutlineCss();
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
