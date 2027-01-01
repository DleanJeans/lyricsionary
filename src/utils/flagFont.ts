// Flags are drawn by the app's own color font (assets/fonts/Flags.ttf, made by scripts/flag-font.py:
// circle flags, LYR-657), so they look the same on Android, iOS and web; Chrome on Windows has none
// of its own. On web it's after the app font in the stack. Android draws a flag emoji with the
// system's emoji font even in a span of the flag font, so on phones Text swaps each flag for the
// font's private code point of it.
// Give it a new number whenever the font file changes (here, App.tsx, scripts/flag-font.py): an iPhone
// keeps a font by its name through an in-app restart, so after an update it went on drawing with the old
// file, which showed as a ? in a box (LYR-665)
export const FLAG_FONT = 'Lyricsionary Flags 2';

// A flag's UTF-16 halves. Matched by hand: on Android, a regex for regional letters found none
const isLetter = (text: string, i: number) => text.charCodeAt(i) === 0xd83c && text.charCodeAt(i + 1) >= 0xdde6 && text.charCodeAt(i + 1) <= 0xddff;
const isBlackFlag = (text: string, i: number) => text.charCodeAt(i) === 0xd83c && text.charCodeAt(i + 1) === 0xdff4;
const isTag = (text: string, i: number) => text.charCodeAt(i) === 0xdb40 && text.charCodeAt(i + 1) >= 0xdc61 && text.charCodeAt(i + 1) <= 0xdc7a;
const isEndTag = (text: string, i: number) => text.charCodeAt(i) === 0xdb40 && text.charCodeAt(i + 1) === 0xdc7f;

/** How long the flag emoji starting at `i` is: two regional letters, or a black flag spelled out with tags (Wales); 0 without one */
function flagLength(text: string, i: number): number {
  if (isLetter(text, i)) return isLetter(text, i + 2) ? 4 : 0;
  if (!isBlackFlag(text, i)) return 0;
  let end = i + 2;
  while (isTag(text, end)) end += 2;
  return end > i + 2 && isEndTag(text, end) ? end + 2 - i : 0;
}

/** The text cut at its flags, each flag on its own at an odd place: ['', '🇫🇷', ' French']; null without one */
export function splitFlags(text: string): string[] | null {
  // Tried first on the flags' first UTF-16 half: nearly every text has neither
  if (text.indexOf('\uD83C') < 0) return null;
  const parts: string[] = [];
  let from = 0;
  for (let i = 0; i < text.length; ) {
    const length = flagLength(text, i);
    if (!length) {
      i++;
      continue;
    }
    parts.push(text.slice(from, i), text.slice(i, i + length));
    from = i += length;
  }
  if (!parts.length) return null;
  parts.push(text.slice(from));
  return parts;
}

/** The flag font's own code point for a flag emoji, as scripts/flag-font.py numbers them */
export function phoneFlag(flag: string): string {
  if (isBlackFlag(flag, 0)) {
    // Spelled out in tag letters, whose second half is 0xdc00 above the letter: gbeng, gbsct or gbwls
    let tags = '';
    for (let i = 2; isTag(flag, i); i += 2) tags += String.fromCharCode(flag.charCodeAt(i + 1) - 0xdc00);
    const at = ['gbeng', 'gbsct', 'gbwls'].indexOf(tags);
    return at < 0 ? flag : String.fromCharCode(0xe000 + 26 * 26 + at);
  }
  return String.fromCharCode(0xe000 + (flag.charCodeAt(1) - 0xdde6) * 26 + flag.charCodeAt(3) - 0xdde6);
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
