import { strToU8, zipSync } from 'fflate';
import { insertMarks, raisedMark } from '../src/utils/books/footnotes';
import { parseEpub, PARSER_VERSION } from '../src/utils/books/epub';
import { cleanLyricWord, splitEdgePunctuation } from '../src/utils/cleanLyrics';
import { placeRemapper, sharedText } from '../src/utils/books/remap';

// Footnote links stay out of the sentences and keep their note (LYR-314)
const epub = (chapter: string, notes: string) =>
  zipSync({
    'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>'),
    'content.opf': strToU8(`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>T</dc:title><dc:language>en</dc:language></metadata>
      <manifest><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/><item id="n" href="notes.xhtml" media-type="application/xhtml+xml"/></manifest>
      <spine><itemref idref="c"/><itemref idref="n" linear="no"/></spine></package>`),
    'c.xhtml': strToU8(`<html><body>${chapter}</body></html>`),
    'notes.xhtml': strToU8(`<html><body>${notes}</body></html>`),
  });

const chapterOf = (chapter: string, notes: string) => parseEpub(epub(chapter, notes)).chapters[0];

describe('book footnotes', () => {
  it('takes a raised linked number out of the word and keeps the note', () => {
    const c = chapterOf(
      '<p>It was warm. Queer Eye star Jonathan Van Ness<a id="r1" href="notes.xhtml#fn1"><sup>1</sup></a> said so. Then more.</p>',
      '<p id="fn1"><a href="c.xhtml#r1">1</a>. Van Ness, <em>Over the Top</em> (2019).</p>',
    );
    expect(c.paragraphs).toEqual([['It was warm.', 'Queer Eye star Jonathan Van Ness said so.', 'Then more.']]);
    expect(c.notes).toEqual([{ paragraph: 0, sentence: 1, at: 'Queer Eye star Jonathan Van Ness'.length, label: '1', text: 'Van Ness, Over the Top (2019).' }]);
  });

  it('keeps the sentences apart when the mark follows the full stop', () => {
    const c = chapterOf('<p>Van Ness.<sup>[<a href="notes.xhtml#x">2</a>]</sup> Next one.</p>', '<div><a id="x"></a><p>Second note.</p></div>');
    expect(c.paragraphs).toEqual([['Van Ness.', 'Next one.']]);
    expect(c.notes).toMatchObject([{ sentence: 0, at: 'Van Ness.'.length, label: '2', text: 'Second note.' }]);
  });

  it('knows a plain link is a note when the note links back', () => {
    const c = chapterOf('<p>A word<a id="back" href="notes.xhtml#t">*</a> here.</p>', '<p id="t"><a href="c.xhtml#back">*</a> A star note.</p>');
    expect(c.paragraphs).toEqual([['A word here.']]);
    expect(c.notes).toMatchObject([{ label: '*', text: 'A star note.' }]);
  });

  it('reads an EPUB 3 noteref, and drops one with no note', () => {
    const c = chapterOf(
      '<p>One<a epub:type="noteref" href="#a">1</a> two<a epub:type="noteref" href="#gone">2</a>.</p><aside epub:type="footnote" id="a"><p>Aside note.</p></aside>',
      '',
    );
    expect(c.paragraphs[0]).toEqual(['One two.']);
    expect(c.notes).toMatchObject([{ at: 3, text: 'Aside note.' }]);
  });

  it('leaves other numbered links and raised numbers alone', () => {
    const c = chapterOf('<p>See page <a href="notes.xhtml#p9">9</a> about x<sup>2</sup>.</p>', '<p id="p9">Page nine text.</p>');
    expect(c.paragraphs).toEqual([['See page 9 about x2.']]);
    expect(c.notes).toBeUndefined();
  });

  it('moves places and recognizes a book imported before, with the numbers in its text', () => {
    const old = [{ title: 'c', paragraphs: [['Intro.'], ['Van Ness1 said so.'], ['Ness2 again.']] }];
    const now = [{ title: 'c', paragraphs: [['Intro.'], ['Van Ness said so.'], ['Ness again.']] }];
    expect(placeRemapper(old, now)({ chapter: 0, paragraph: 2 })).toEqual({ chapter: 0, paragraph: 2 });
    expect(sharedText(old, now)).toBe(1);
  });

  it('puts marks into the version pane\'s plain sentences', () => {
    const out = insertMarks([{ text: 'Van ' }, { text: 'Ness said.' }], [{ at: 8 }]);
    expect(out).toEqual([{ text: 'Van ' }, { text: 'Ness' }, { note: { at: 8 } }, { text: ' said.' }]);
    expect(raisedMark('12')).toBe('¹²');
    expect(raisedMark('*')).toBe('*');
  });
});

// Marks in square brackets, linked or only typed, and the word tapped beside one (LYR-467)
describe('bracketed footnote numbers', () => {
  it('takes a linked [10] out though nothing else calls it a note', () => {
    const c = chapterOf(
      '<p>Il n’est pas pour autant foutu<a href="notes.xhtml#t10">[10]</a>.” Puis.</p><p>Ou <span>[<a href="notes.xhtml#t11">11</a>]</span> ainsi.</p>',
      '<div id="t10"><p>Dixième note.</p></div><p id="t11">Onzième note.</p>',
    );
    expect(c.paragraphs[0][0]).toBe('Il n’est pas pour autant foutu.”');
    expect(c.paragraphs[1]).toEqual(['Ou ainsi.']);
    expect(c.notes).toMatchObject([{ label: '10', text: 'Dixième note.' }, { label: '11', text: 'Onzième note.' }]);
  });

  it('finds the note of a typed [10] by the paragraph that starts with it', () => {
    const c = chapterOf('<p>Pour autant foutu[10].” Puis[99].</p>', '<div><p>[10] Dixième note.</p><p>[11] Onzième note.</p></div>');
    expect(c.paragraphs[0].join(' ')).toBe('Pour autant foutu.” Puis[99].');
    expect(c.notes).toMatchObject([{ label: '10', text: 'Dixième note.', at: 'Pour autant foutu.”'.length - 2 }]);
  });

  it('opens the word without the number when it is still in the text', () => {
    expect(cleanLyricWord('foutu[10].”')).toBe('foutu');
    expect(cleanLyricWord('foutu.”[10]')).toBe('foutu');
    expect(cleanLyricWord('[10]')).toBe('10');
    expect(splitEdgePunctuation('foutu[10].”')).toEqual({ leading: '', core: 'foutu', trailing: '[10].”' });
    expect(splitEdgePunctuation('(mich?)')).toEqual({ leading: '(', core: 'mich', trailing: '?)' });
  });
});

// Each way an EPUB writes a mark, with made-up text (LYR-314)
describe('shapes of a footnote mark', () => {
  const note = '<p id="n1"><a href="c.xhtml#gone">1</a>.\u2002A made-up note.</p>';
  const one = (chapter: string, notes = note, head = '') => {
    const c = chapterOf(`${head}<p>${chapter}</p>`, notes);
    return { text: c.paragraphs.map((p) => p.join(' ')).join('|'), labels: (c.notes ?? []).map((n) => n.label) };
  };
  const found = { text: 'Say (in English doorstep) now.', labels: ['1'] };

  it.each([
    ['a link after an empty anchor, raised by a class', '<span class="i">doorstep</span><span id="a1"></span><a href="notes.xhtml#n1" class="up">1</a>', '<style>.up { vertical-align: 70%; font-size: 0.6em }</style>'],
    ['a bare link against the word', 'doorstep<a href="notes.xhtml#n1">1</a>', ''],
    ['inside em', '<em>doorstep<a href="notes.xhtml#n1">1</a></em>', ''],
    ['right after em', '<em>doorstep</em><a href="notes.xhtml#n1">1</a>', ''],
    ['sup inside the link', 'doorstep<a href="notes.xhtml#n1"><sup>1</sup></a>', ''],
    ['the link inside sup', 'doorstep<sup><a href="notes.xhtml#n1">1</a></sup>', ''],
    ['raised by the class of a span around the link', 'doorstep <span class="up"><a href="notes.xhtml#n1">1</a></span>', '<style>.up { vertical-align: super }</style>'],
    ['raised by the class of a span inside the link', 'doorstep <a href="notes.xhtml#n1"><span class="up">1</span></a>', '<style>.up { position: relative; top: -0.5em }</style>'],
    ['with brackets', 'doorstep<span>[</span><a href="notes.xhtml#n1">1</a><span>]</span>', ''],
    ['in parentheses inside the link', 'doorstep<sup><a href="notes.xhtml#n1">(1)</a></sup>', ''],
    ['role noteref', 'doorstep<a role="doc-noteref" href="notes.xhtml#n1">1</a>', ''],
    ['epub:type noteref', 'doorstep <a epub:type="noteref" href="notes.xhtml#n1">1</a>', ''],
    ['a link to the notes page as a whole', 'doorstep<a href="notes.xhtml">1</a>', ''],
    ['a spaced link to a notes page whose note starts with the number', 'doorstep <a href="notes.xhtml#n1">1</a>', ''],
  ])('%s', (_, mark, head) => {
    expect(one(`Say (in English ${mark}) now.`, note, head)).toEqual(found);
  });

  it('leaves ordinary numbers and links as text', () => {
    expect(one('H<sub>2</sub>O and H<a href="notes.xhtml#n1">2</a>O on the 2<sup>nd</sup> day.').text).toBe('H2O and H2O on the 2nd day.');
    expect(one('See chapter <a href="notes.xhtml#h">3</a>, or ch<a href="notes.xhtml#h">4</a>.', '<div><h1 id="h">3. A chapter</h1></div>')).toEqual({ text: 'See chapter 3, or ch4.', labels: [] });
    expect(one('See page <a href="notes.xhtml#p9">9</a>.', '<p id="p9">Page nine text.</p>')).toEqual({ text: 'See page 9.', labels: [] });
    expect(one('In 1995<a href="http://x.org/#a">1</a> it was.').labels).toEqual([]);
  });
});

it('has a new importer version, so books read before are read again', () => {
  expect(PARSER_VERSION).toBeGreaterThan(1);
});
