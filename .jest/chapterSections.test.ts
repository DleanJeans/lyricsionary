import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import type { BookChapter } from '../src/types';
import { parseEpub } from '../src/utils/books/epub';
import { chapterEntries, chapterSections, currentEntry, isOpen, sectionAt, shownEntries } from '../src/utils/books/chapterSections';
import { bookParagraphFor } from '../src/utils/books/splitView';

// The Chapters dialog lists the headings inside each chapter, and rows with others under them fold (LYR-415)
const TEXT = '<p class="txt">La perspective de cet esprit a fini par dominer notre théorie, et nous avons tous été élevés dans cette croyance depuis très longtemps.</p>';

const chapterOf = (body: string, title = '1 - Nous sommes tous multiples', css = ''): BookChapter => ({
  ...parseEpub(
    zipSync({
      'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>'),
      'content.opf': strToU8(`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>T</dc:title><dc:language>fr</dc:language></metadata>
        <manifest><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>`),
      'c.xhtml': strToU8(`<html><head><style>${css}</style></head><body>${body}${TEXT.repeat(4)}</body></html>`),
    }),
  ).chapters[0],
  title,
});
const titles = (chapter: BookChapter) => chapterSections(chapter).map((s) => `${'>'.repeat(s.depth)}${s.title}`);

describe('chapterSections', () => {
  it('lists the headings of a chapter without its own title, even one over several lines', () => {
    const css = '.num{font-size:1.4em;font-weight:bold;text-align:center} .chap{font-size:170%;text-align:center}';
    const c = chapterOf(`<p class="num">1</p><p class="chap">Nous sommes<br/>tous multiples</p><h2>Un peu d’histoire</h2>${TEXT}<h2>La suite</h2>`, undefined, css);
    expect(chapterSections(c)).toEqual([
      { title: 'Un peu d’histoire', paragraph: 3, depth: 0 },
      { title: 'La suite', paragraph: 5, depth: 0 },
    ]);
  });

  it('takes the first heading as the title when the table of contents words it another way', () => {
    expect(titles(chapterOf(`<h1>Kapitel Eins</h1>${TEXT}<h2>Un</h2>`, 'I'))).toEqual(['Un']);
  });

  it('keeps a first heading that comes after text', () => {
    expect(titles(chapterOf(`${TEXT}<h2>Un</h2>`))).toEqual(['Un']);
  });

  it('nests smaller headings under bigger ones, plain-sized bold ones too', () => {
    expect(titles(chapterOf(`<h1>Titre</h1>${TEXT}<h2>A</h2>${TEXT}<h3>A1</h3>${TEXT}<h4>A1a</h4>${TEXT}<h3>A2</h3>${TEXT}<h2>B</h2>`, 'Titre'))).toEqual(['A', '>A1', '>>A1a', '>A2', 'B']);
  });

  it('leaves out bold sentences, lists of bold lines, boxes, signatures and ornaments', () => {
    const css = '.box{border:1px solid #000} .r{text-align:right;font-size:1.5em} .o{font-size:2em}';
    const body = `${TEXT}<p><b>Ceci est important.</b></p>${TEXT}<p><b>Un</b></p><p><b>Deux</b></p><p><b>Trois</b></p>${TEXT}<div class="box"><h3>Exercice</h3>${TEXT}</div><p class="r">Dr Kolk</p>${TEXT}<p class="o">* * *</p>`;
    expect(titles(chapterOf(body, undefined, css))).toEqual([]);
  });

  it('keeps small headings right under each other', () => {
    expect(titles(chapterOf(`${TEXT}<h3>Un</h3><h4>Deux</h4>`))).toEqual(['Un', '>Deux']);
  });

  it('names the heading being read, and none before the first one', () => {
    const sections = chapterSections(chapterOf(`${TEXT}<h2>Un</h2>${TEXT}<h2>Deux</h2>`));
    expect([0, 1, 2, 3, 6].map((p) => sectionAt(sections, p)?.title)).toEqual([undefined, 'Un', 'Un', 'Deux', 'Deux']);
  });

  it('leaves the chapter count off the Read screen\'s chapter buttons', () => {
    const src = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    const labels = src.split('\n').filter((line) => /label=\{(shownChapter\.text\}|`\$\{besideFlag)/.test(line));
    expect(labels).toHaveLength(2);
    for (const line of labels) expect(line).not.toContain(' · ');
  });

  it('has none for a book imported before its looks were saved', () => {
    expect(chapterSections({ title: 'x', paragraphs: [['A'], ['B']] })).toEqual([]);
  });
});

describe('chapter list', () => {
  const heading = (paragraph: number, size = 1.5) => ({ paragraph, size, bold: true });
  const paragraphs = Array.from({ length: 9 }, (_, i) => [`P${i}`]);
  const chapters: BookChapter[] = [
    { title: 'Part', paragraphs: [['Part']] },
    { title: 'One', level: 1, paragraphs, styles: [heading(2), heading(4, 1.2), heading(6)] },
    { title: 'Two', level: 1, paragraphs, styles: [heading(3)] },
    { title: 'End', paragraphs },
  ];
  const entries = chapterEntries(chapters);
  const shown = (chapter: number, tapped: [string, boolean][] = []) => shownEntries(entries, chapter, new Map(tapped)).map((e) => e.key);

  it('puts headings under their chapter, and knows what each row holds', () => {
    expect(entries.map((e) => [e.key, e.depth, e.holds])).toEqual([
      ['0', 0, 'chapters'],
      ['1', 1, 'sections'],
      ['1.2', 2, 'sections'],
      ['1.4', 3, undefined],
      ['1.6', 2, undefined],
      ['2', 1, 'sections'],
      ['2.3', 2, undefined],
      ['3', 0, undefined],
    ]);
    expect(chapterEntries(chapters)).toBe(entries);
  });

  it('shows every chapter, and the headings of the one being read', () => {
    expect(shown(1)).toEqual(['0', '1', '1.2', '1.4', '1.6', '2', '3']);
    expect(shown(2)).toEqual(['0', '1', '2', '2.3', '3']);
  });

  it('folds and unfolds what is tapped, with all that is under it', () => {
    expect(shown(1, [['1.2', false]])).toEqual(['0', '1', '1.2', '1.6', '2', '3']);
    expect(shown(1, [['1', false]])).toEqual(['0', '1', '2', '3']);
    expect(shown(3, [['2', true]])).toEqual(['0', '1', '2', '2.3', '3']);
    expect(shown(1, [['0', false]])).toEqual(['0', '3']);
    expect(isOpen(entries[1], 1, new Map([['1', false]]))).toBe(false);
  });

  it('knows the row being read', () => {
    expect(currentEntry(entries, 1, 0)?.key).toBe('1');
    expect(currentEntry(entries, 1, 5)?.key).toBe('1.4');
    expect(currentEntry(entries, 1, 8)?.key).toBe('1.6');
  });

  it("takes a heading of the version to the book's paragraph paired with it, or the one before", () => {
    const row = (a: number[], b: number[]) => ({ a, b, lines: false });
    const rows = [row([0], [0]), row([1, 2], [1]), row([], [2]), row([3], [3])];
    expect(bookParagraphFor(rows, 1)).toBe(1);
    expect(bookParagraphFor(rows, 2)).toBe(1);
    expect(bookParagraphFor(rows, 3)).toBe(3);
  });

  it('is what both chapter buttons of the reader open, and never cuts a title', () => {
    expect(readFileSync('src/screens/ReadScreen.tsx', 'utf8').match(/<ChapterListDialog\n/g)).toHaveLength(2);
    expect(readFileSync('src/components/ChapterListDialog.tsx', 'utf8')).not.toMatch(/numberOfLines|ellipsizeMode/);
  });
});
