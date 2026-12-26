/**
 * Book fonts from Google Fonts (LYR-482): the list shipped with the app, which languages a font can write, and the
 * font names a book's text is drawn with. The files themselves are kept by services/bookFontFiles(.web).
 */
import type { TextStyle } from 'react-native';
import { languageKey } from '../../constants/languages';
import list from './googleFonts.json';

export interface BookFont {
  family: string;
  category: string;
  subsets: string[];
  /** The weight its regular face is read at; 400 but for the few families without one */
  weight: number;
  bold: boolean;
  italic: boolean;
  boldItalic: boolean;
  /** A family that only comes slanted */
  slanted: boolean;
}

/** The faces a book uses: regular, bold, italic and bold italic */
export type Face = 'r' | 'b' | 'i' | 'bi';

const CATEGORY_NAMES = ['Sans serif', 'Serif', 'Display', 'Handwriting', 'Monospace'];

const fonts: BookFont[] = (list as [string, number, string, number, number][]).map(([family, category, subsets, weight, flags]) => ({
  family,
  category: CATEGORY_NAMES[category],
  subsets: subsets.split(' '),
  weight,
  bold: !!(flags & 1),
  italic: !!(flags & 2),
  boldItalic: !!(flags & 4),
  slanted: !!(flags & 8),
}));
const byFamily = new Map(fonts.map((f) => [f.family, f]));

export const findBookFont = (family: string | null | undefined): BookFont | undefined => byFamily.get(family ?? '');

/** Shown before anything is searched */
export const READING_FONTS = [
  'Literata', 'Lora', 'Merriweather', 'Source Serif 4', 'EB Garamond', 'Noto Serif', 'Crimson Text', 'PT Serif',
  'Atkinson Hyperlegible', 'Nunito Sans', 'Lexend', 'Noto Serif KR', 'Noto Serif JP', 'Noto Serif SC',
];

/** The script a language needs from a font, for the languages that don't do with plain Latin */
const SUBSETS: Record<string, string[]> = {
  japanese: ['japanese'], korean: ['korean'], chinese: ['chinese-simplified', 'chinese-traditional'], cantonese: ['chinese-hongkong', 'chinese-traditional'],
  russian: ['cyrillic'], bulgarian: ['cyrillic'], ukrainian: ['cyrillic'], macedonian: ['cyrillic'], belarusian: ['cyrillic'], kazakh: ['cyrillic-ext'], mongolian: ['cyrillic-ext'],
  greek: ['greek'], arabic: ['arabic'], persian: ['arabic'], urdu: ['arabic'], hebrew: ['hebrew'], yiddish: ['hebrew'],
  hindi: ['devanagari'], nepali: ['devanagari'], marathi: ['devanagari'], sanskrit: ['devanagari'], thai: ['thai'], vietnamese: ['vietnamese'],
  bengali: ['bengali'], punjabi: ['gurmukhi'], tamil: ['tamil'], telugu: ['telugu'], armenian: ['armenian'], georgian: ['georgian'], khmer: ['khmer'], lao: ['lao'],
  polish: ['latin-ext'], czech: ['latin-ext'], slovak: ['latin-ext'], slovene: ['latin-ext'], croatian: ['latin-ext'], bosnian: ['latin-ext'], serbian: ['cyrillic', 'latin-ext'],
  hungarian: ['latin-ext'], romanian: ['latin-ext'], turkish: ['latin-ext'], latvian: ['latin-ext'], lithuanian: ['latin-ext'], esperanto: ['latin-ext'], hawaiian: ['latin-ext'],
};

/** Whether a font has the letters of a language (a name or a code); any one of its scripts will do */
export function fontCovers(family: string, language: string | null | undefined): boolean {
  const font = findBookFont(family);
  if (!font) return false;
  const needed = SUBSETS[languageKey(language?.trim() ?? '')] ?? ['latin'];
  return needed.some((subset) => font.subsets.includes(subset));
}

/** Fonts whose name holds the query, names that start with it first; `language` leaves out those without its letters */
export function searchBookFonts(query: string, language?: string): BookFont[] {
  const q = query.trim().toLowerCase();
  const found = q ? fonts.filter((f) => f.family.toLowerCase().includes(q)) : READING_FONTS.map((n) => byFamily.get(n)!).filter(Boolean);
  const covered = language === undefined ? found : found.filter((f) => fontCovers(f.family, language));
  return q ? covered.sort((a, b) => Number(b.family.toLowerCase().startsWith(q)) - Number(a.family.toLowerCase().startsWith(q))) : covered;
}

/** Fonts of these scripts are several MB each */
export const isLargeFont = (font: BookFont) => font.subsets.some((s) => /^(korean|japanese|chinese)/.test(s));

export function facesOf(font: BookFont): Face[] {
  return ['r', ...(font.bold ? ['b' as const] : []), ...(font.italic ? ['i' as const] : []), ...(font.boldItalic ? ['bi' as const] : [])];
}

/** The name a face is registered under: each is a family of its own, as with the app's own fonts */
export const faceName = (family: string, face: Face) => `gf-${family.replace(/ /g, '_')}-${face}`;
/** A sample holds only its own letters, so each text is a font of its own */
export const sampleName = (family: string, text: string) => `gfs-${family.replace(/ /g, '_')}-${[...text].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 1000003, 7)}`;

const SAMPLES: Record<string, string> = {
  french: 'Déjà l’été s’achève, ô forêt.', german: 'Über den Wäldern wird es früh.', spanish: '¿Mañana lloverá en la montaña?', italian: 'Perché la città è così quieta?',
  portuguese: 'Amanhã a canção começa às três.', polish: 'Zażółć gęślą jaźń.', turkish: 'Yağmur şimdi başlıyor.', vietnamese: 'Tiếng Việt có nhiều dấu.',
  russian: 'Утром она открыла окно.', greek: 'Το πρωί άνοιξε το παράθυρο.', japanese: '朝、窓を開けて海を見た。', korean: '아침에 창문을 열었다.',
  chinese: '早上她打开窗户看海。', cantonese: '朝早佢打開窗睇海。', arabic: 'فتحت النافذة في الصباح.', hebrew: 'בבוקר היא פתחה את החלון.',
  hindi: 'सुबह उसने खिड़की खोली।', thai: 'ตอนเช้าเธอเปิดหน้าต่าง',
};
export const sampleText = (language: string | null | undefined) => SAMPLES[languageKey(language?.trim() ?? '')] ?? 'The quick brown fox jumps over the lazy dog.';

/** Which face a weight and style in Google's CSS is */
export const faceOf = (weight: number, italic: boolean, font: BookFont): Face => {
  const heavy = font.bold && weight === 700 && font.weight !== 700;
  const slant = italic && !font.slanted;
  return heavy && slant ? 'bi' : heavy ? 'b' : slant ? 'i' : 'r';
};

/** Google Fonts' stylesheet for a font's faces; with `text`, only the regular face and only those letters */
export function fontCssUrl(font: BookFont, text?: string): string {
  const faces: Face[] = text === undefined ? facesOf(font) : ['r'];
  const tuples = faces
    .map((face) => [face === 'i' || face === 'bi' || font.slanted ? 1 : 0, face === 'b' || face === 'bi' ? 700 : font.weight])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map((t) => t.join(','));
  const url = `https://fonts.googleapis.com/css2?family=${font.family.replace(/ /g, '+')}:ital,wght@${tuples.join(';')}`;
  return text === undefined ? url : `${url}&text=${encodeURIComponent(text)}`;
}

export interface CssFace {
  face: Face;
  url: string;
  unicodeRange?: string;
}

export function parseFontCss(css: string, font: BookFont): CssFace[] {
  return [...css.matchAll(/@font-face\s*{([^}]*)}/g)].flatMap(([, block]) => {
    const url = /url\(['"]?([^'")]+)/.exec(block)?.[1];
    if (!url) return [];
    const italic = /font-style:\s*italic/.test(block);
    const weight = Number(/font-weight:\s*(\d+)/.exec(block)?.[1] ?? 400);
    const unicodeRange = /unicode-range:\s*([^;]+)/.exec(block)?.[1].trim();
    return [{ face: faceOf(weight, italic, font), url, ...(unicodeRange ? { unicodeRange } : {}) }];
  });
}

/** The style that draws text in an added font. A face the font lacks falls back to its regular one */
export function bookFontStyle(family: string, { bold = false, italic = false } = {}): TextStyle {
  const font = findBookFont(family);
  const face: Face = bold && italic && font?.boldItalic ? 'bi' : bold && font?.bold ? 'b' : italic && font?.italic ? 'i' : 'r';
  const name = faceName(family, face);
  return {
    // Web: letters the font lacks come from the app's font
    fontFamily: typeof document !== 'undefined' ? `${name}, GoogleSans` : name,
    ...(italic && !face.includes('i') ? { fontStyle: 'italic' as const } : {}),
  };
}
