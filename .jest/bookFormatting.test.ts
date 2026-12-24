import { strToU8, zipSync } from 'fflate';
import { parseEpub } from '../src/utils/books/epub';
import { readRules } from '../src/utils/books/epubStyles';
import { placeRemapper, sharedText } from '../src/utils/books/remap';

// The look a book gives its titles, quotes and authors comes from its own stylesheet (LYR-358)
const FILLER = '<p class="txt">La perspective de cet esprit a fini par dominer notre théorie, et nous avons tous été élevés dans cette croyance depuis très longtemps.</p>'.repeat(4);

const chapterOf = (body: string, css = '', head = '') =>
  parseEpub(
    zipSync({
      'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="O/content.opf"/></rootfiles></container>'),
      'O/content.opf': strToU8(`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>T</dc:title><dc:language>fr</dc:language></metadata>
        <manifest><item id="c" href="Text/c.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>`),
      'O/Styles/s.css': strToU8(css),
      'O/Styles/more.css': strToU8('.imported { text-align: center }'),
      'O/Text/c.xhtml': strToU8(`<?xml version="1.0"?><html><head><title>x</title><link rel="stylesheet" type="text/css" href="../Styles/s.css"/>${head}</head><body>${body}${FILLER}</body></html>`),
    }),
  ).chapters[0];

const styleOf = (body: string, css?: string, head?: string) => chapterOf(body, css, head).styles;

describe('book formatting', () => {
  it('reads titles marked by classes, over several lines', () => {
    const c = chapterOf('<p class="num">1</p><p class="chap">Nous sommes<br/>tous multiples</p><h2>Un peu d’histoire</h2>', '.num{font-size:1.4em;font-weight:bold;text-align:center} p.chap{font-size:170%;text-align:center}');
    expect(c.paragraphs.slice(0, 4)).toEqual([['1'], ['Nous sommes'], ['tous multiples'], ['Un peu d’histoire']]);
    expect(c.styles).toEqual([
      { paragraph: 0, size: 1.4, bold: true, align: 'center' },
      { paragraph: 1, size: 1.7, align: 'center', tight: true },
      { paragraph: 2, size: 1.7, align: 'center' },
      { paragraph: 3, size: 1.5, bold: true },
    ]);
  });

  it('keeps the paragraphs of a bordered quote in one box, with their italics', () => {
    const c = chapterOf(
      '<div class="enc"><p>C’était <i>autre chose</i>. Quand <em>même</em> !</p><p>série <span class="it">Queer Eye</span></p></div><div class="enc"><p>Autre.</p></div>',
      '.enc{border:1px solid #000;padding:1em} .it{font-style:italic}',
    );
    expect(c.styles).toEqual([
      { paragraph: 0, box: 'start', spans: [{ sentence: 0, from: 8, to: 19, italic: true }, { sentence: 1, from: 6, to: 10, italic: true }] },
      { paragraph: 1, box: 'more', spans: [{ sentence: 0, from: 6, to: 15, italic: true }] },
      { paragraph: 2, box: 'start' },
    ]);
  });

  it('reads a right-aligned author in small capitals, and a plain blockquote', () => {
    expect(styleOf('<blockquote><p>Une idée.</p></blockquote><p class="sign"><span class="pc">Dr Kolk</span></p>', '.sign{text-align:right}.sign .pc{font-variant:small-caps}')).toEqual([
      { paragraph: 0, inset: true },
      { paragraph: 1, align: 'right', spans: [{ sentence: 0, from: 0, to: 7, caps: true }] },
    ]);
  });

  it('counts what most of the book does as plain text', () => {
    expect(styleOf('<p class="big">Titre</p>', 'body{font-size:0.9em} .txt{font-size:1.2em;margin:0 0 0 2em;text-align:justify} .big{font-size:2.4em}')).toEqual([{ paragraph: 0, size: 1.8 }]);
    expect(styleOf('', '.txt{color:red}')).toBeUndefined();
  });

  it('follows the cascade: specificity, order, style attributes, imports and media', () => {
    const css = '@import url("more.css"); @page{margin:1em} /* p{text-align:center} */ p.a.b{text-align:right} p.a{text-align:center} @media print{p.c{text-align:right}} @media screen{p.d{text-align:right}} p.e::first-letter{font-size:3em} p:weird(x){font-size:3em}';
    expect(styleOf('<p class="a b">1.</p><p class="a" style="text-align:left">2.</p><p class="c">3.</p><p class="d">4.</p><p class="e">5.</p><p class="imported">6.</p>', css)).toEqual([
      { paragraph: 0, align: 'right' },
      { paragraph: 3, align: 'right' },
      { paragraph: 5, align: 'center' },
    ]);
    expect(styleOf('<p class="a">1.</p>', '', '<style>.a{text-align:center}</style>')).toEqual([{ paragraph: 0, align: 'center' }]);
    expect(readRules('a{b:c} @font-face{x:y} d{e:f').map((r) => r.selector)).toEqual(['a', 'd']);
  });

  it('is no box without a line on each side, or in a table', () => {
    expect(styleOf('<h4 class="u">Sous-titre</h4><div class="none"><p>Un.</p></div>', '.u{border-bottom:1px solid;font-weight:normal} .none{border:1px solid;border:0}')).toBeUndefined();
  });

  it('leaves no brackets around a footnote number, and finds the place of a book that has them', () => {
    const c = chapterOf('<p>la série <i>Queer Eye</i><sup>[ <a id="r6" href="#n6">6</a>]</sup></p><p id="n6"><a href="#r6">6</a>. Une note.</p>');
    expect(c.paragraphs[0]).toEqual(['la série Queer Eye']);
    expect(c.notes).toEqual([{ paragraph: 0, sentence: 0, at: 18, label: '6', text: 'Une note.' }]);
    expect(c.styles?.[0]).toEqual({ paragraph: 0, spans: [{ sentence: 0, from: 9, to: 18, italic: true }] });
    const old = [{ title: 'c', paragraphs: [['Intro.'], ['la série Queer Eye[]']] }];
    const now = [{ title: 'c', paragraphs: [['Intro.'], ['Autre.'], ['la série Queer Eye']] }];
    expect(placeRemapper(old, now)({ chapter: 0, paragraph: 1 })).toEqual({ chapter: 0, paragraph: 2 });
    expect(sharedText(old, now)).toBe(1);
  });
});
