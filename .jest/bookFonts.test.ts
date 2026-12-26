import { bookFontStyle, facesOf, findBookFont, fontCovers, fontCssUrl, parseFontCss, searchBookFonts } from '../src/utils/books/bookFonts';
import { readBookSettings } from '../src/utils/books/readSettings';
import { spanFont } from '../src/utils/books/paragraphLook';

const lora = findBookFont('Lora')!;

// LYR-482: Google Fonts in Book Display Settings
describe('book fonts', () => {
  it('searches the shipped list, names that start with the query first', () => {
    expect(searchBookFonts('lora')[0].family).toBe('Lora');
    expect(searchBookFonts('comic zans')).toEqual([]);
    expect(searchBookFonts('').map((f) => f.family)).toContain('Literata');
  });

  it('knows which languages a font has the letters of', () => {
    expect(fontCovers('Lora', 'French')).toBe(true);
    expect(fontCovers('Lora', 'ru')).toBe(true);
    expect(fontCovers('Lora', 'Korean')).toBe(false);
    expect(fontCovers('Noto Serif KR', 'Korean')).toBe(true);
    expect(searchBookFonts('lora', 'Korean').map((f) => f.family)).not.toContain('Lora');
  });

  it('asks Google for the faces the font has, or a few letters of its regular one', () => {
    expect(facesOf(lora)).toEqual(['r', 'b', 'i', 'bi']);
    expect(fontCssUrl(lora)).toBe('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,700;1,400;1,700');
    expect(fontCssUrl(lora, 'Été')).toBe('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400&text=%C3%89t%C3%A9');
  });

  it('reads the files and their faces from the stylesheet', () => {
    const css = `/* latin */ @font-face { font-family: 'Lora'; font-style: italic; font-weight: 700; src: url(https://x/a.woff2) format('woff2'); unicode-range: U+0000-00FF; }
      @font-face { font-family: 'Lora'; font-style: normal; font-weight: 400; src: url(https://x/b.ttf); }`;
    expect(parseFontCss(css, lora)).toEqual([
      { face: 'bi', url: 'https://x/a.woff2', unicodeRange: 'U+0000-00FF' },
      { face: 'r', url: 'https://x/b.ttf' },
    ]);
  });

  it('draws bold and italic with the font’s own faces', () => {
    expect(bookFontStyle('Lora', { bold: true, italic: true })).toEqual({ fontFamily: 'gf-Lora-bi' });
    // No italic of its own: the regular face, slanted
    expect(bookFontStyle('Lobster', { italic: true })).toEqual({ fontFamily: 'gf-Lobster-r', fontStyle: 'italic' });
    expect(spanFont(undefined, false, 'Lora')).toEqual({ fontFamily: 'gf-Lora-r' });
    expect(spanFont({ italic: true }, false, 'Lora')).toEqual({ fontFamily: 'gf-Lora-i' });
  });

  it('keeps the chosen and added fonts, dropping names that are not fonts', () => {
    const learn = { fontSize: 18, showEmoji: true, showMeaning: true, showIpa: true, showIpaBrackets: true, wideWordSpacing: false, annotationGap: 0, highlightNewWords: false, quietKnownWords: false, showMasteryLevelColors: true, autoPlayAudio: true };
    expect(readBookSettings(null, learn)).toMatchObject({ font: '', fonts: [] });
    expect(readBookSettings(JSON.stringify({ font: 'Lora', fonts: ['Lora', 'Nope', 'Lora'] }), learn)).toMatchObject({ font: 'Lora', fonts: ['Lora'] });
    expect(readBookSettings(JSON.stringify({ font: 'Nope', fonts: {} }), learn)).toMatchObject({ font: '', fonts: [] });
  });
});
