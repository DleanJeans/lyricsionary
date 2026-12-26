import { strToU8, zipSync } from 'fflate';
import { create } from 'zustand';
import type { Book, WordContext } from '../src/types';
import { buildChapters, navTocEntries, ncxTocEntries, parseEpub, xhtmlParagraphs } from '../src/utils/books/epub';
import { chapterList, placeRemapper } from '../src/utils/books/remap';
import { driveWork } from '../src/utils/books/driveBooks';
import { mergeBooks } from '../src/services/sync/records';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
const savedTexts = new Map<string, unknown>();
vi.mock('../src/services/bookText', () => ({
  saveBookText: async (text: { bookId: string }) => void savedTexts.set(text.bookId, text),
  loadBookText: async (id: string) => savedTexts.get(id) ?? null,
  deleteBookText: async (id: string) => void savedTexts.delete(id),
  pickBookFile: async () => null,
}));
vi.mock('../src/services/bookCover', () => ({
  saveBookCover: async () => {},
  loadBookCover: async () => null,
  deleteBookCover: async () => {},
}));
// Only the words and updateWordEntries, for word contexts that move with a rebuilt book
const wordStore = create<{ words: { id: string; contexts: WordContext[] }[]; writes: number; updateWordEntries: (changes: Map<string, { contexts: WordContext[] }>) => Promise<void> }>((set, get) => ({
  words: [],
  writes: 0,
  updateWordEntries: async (changes) => set({ words: get().words.map((w) => ({ ...w, ...changes.get(w.id) })), writes: get().writes + 1 }),
}));
vi.mock('../src/store/useStore', () => ({ useStore: wordStore }));

// A made-up book shaped like an EPUB 2 export with parts (LYR-227): an NCX whose navMap nests chapters in parts and
// whose pageList names pages by number, and spine files the contents don't name (a chapter's second half, notes)
const CONTAINER = `<?xml version="1.0"?><container><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>`;
const OPF = `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Le Livre</dc:title><dc:language>fr</dc:language></metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="title" href="text/title.xhtml" media-type="application/xhtml+xml"/>
    <item id="intro" href="text/intro.xhtml" media-type="application/xhtml+xml"/>
    <item id="intro2" href="text/intro2.xhtml" media-type="application/xhtml+xml"/>
    <item id="p1" href="text/p1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c1" href="text/c1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c1b" href="text/c1b.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="text/c2.xhtml" media-type="application/xhtml+xml"/>
    <item id="end" href="text/end.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="title"/><itemref idref="intro"/><itemref idref="intro2"/><itemref idref="p1"/><itemref idref="c1"/><itemref idref="c1b"/><itemref idref="c2"/><itemref idref="end"/>
  </spine>
</package>`;
const NCX = `<?xml version="1.0"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <docTitle><text>Le Livre</text></docTitle>
  <navMap>
    <navPoint id="n0"><navLabel><text>Couverture</text></navLabel><content src="text/cover.xhtml"/></navPoint>
    <navPoint id="n1"><navLabel><text>Page de titre</text></navLabel><content src="text/title.xhtml"/></navPoint>
    <navPoint id="n2"><navLabel><text>Avant-propos</text></navLabel><content src="text/intro.xhtml"/></navPoint>
    <navPoint id="n3"><navLabel><text>PREMIÈRE PARTIE - Le début</text></navLabel><content src="text/p1.xhtml"/>
      <navPoint id="n4"><navLabel><text>1 - Un matin</text></navLabel><content src="text/c1.xhtml"/></navPoint>
      <navPoint id="n5"><navLabel><text>2 - Le soir</text></navLabel><content src="text/c2.xhtml#ch2"/></navPoint>
    </navPoint>
    <navPoint id="n6"><navLabel><text>Notes</text></navLabel><content src="text/end.xhtml"/></navPoint>
  </navMap>
  <pageList>
    <pageTarget id="p15" type="normal" value="15"><navLabel><text>15</text></navLabel><content src="text/intro2.xhtml"/></pageTarget>
    <pageTarget id="p16" type="normal" value="16"><navLabel><text>16</text></navLabel><content src="text/c1b.xhtml"/></pageTarget>
  </pageList>
</ncx>`;
const page = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>${body}</body></html>`;
const FILES: Record<string, string> = {
  'text/title.xhtml': page('<div><img src="t.png"/></div>'),
  'text/intro.xhtml': page('<h1>Avant-propos</h1><p>Il était une fois.</p>'),
  'text/intro2.xhtml': page('<h1>INTRODUCTION</h1><p>La suite de l’avant-propos.</p>'),
  'text/p1.xhtml': page('<h1>PREMIÈRE PARTIE</h1><p>Le début</p>'),
  'text/c1.xhtml': page('<h2>1</h2><p>Un matin, il pleuvait.</p>'),
  'text/c1b.xhtml': page('<p>Puis le soleil revint.</p>'),
  'text/c2.xhtml': page('<p>La fin du matin.</p><h2 id="ch2">2</h2><p>Le soir tomba.</p>'),
  'text/end.xhtml': page('<p>1. Une note.</p>'),
};
const book = (files = FILES, ncx = NCX) =>
  zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(CONTAINER),
    'content.opf': strToU8(OPF),
    'toc.ncx': strToU8(ncx),
    ...Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])),
  });

describe('EPUB chapters from the table of contents (LYR-227)', () => {
  it('follows the NCX navMap with its parts, not the page list, folding untitled files into the chapter before them', () => {
    const parsed = parseEpub(book());
    expect(parsed.chapters.map((c) => [c.level ?? 0, c.title])).toEqual([
      [0, 'Avant-propos'],
      [0, 'PREMIÈRE PARTIE - Le début'],
      [1, '1 - Un matin'],
      [1, '2 - Le soir'],
      [0, 'Notes'],
    ]);
    // The untitled second file of the foreword and of chapter 1 belong to them; chapter 2 starts at its anchor
    expect(parsed.chapters[0].paragraphs).toEqual([['Avant-propos'], ['Il était une fois.'], ['INTRODUCTION'], ['La suite de l’avant-propos.']]);
    expect(parsed.chapters[2].paragraphs).toEqual([['1'], ['Un matin, il pleuvait.'], ['Puis le soleil revint.'], ['La fin du matin.']]);
    expect(parsed.chapters[3].paragraphs).toEqual([['2'], ['Le soir tomba.']]);
    // Nothing named by a page number or "Chapter n"
    expect(parsed.chapters.some((c) => /^\d+$|^Chapter \d+$/.test(c.title))).toBe(false);
  });

  it('keeps a part with no text of its own as its title, and drops an empty entry with nothing under it', () => {
    const files = { ...FILES, 'text/p1.xhtml': page('<div><img src="p.png"/></div>') };
    const parsed = parseEpub(book(files));
    expect(parsed.chapters[1]).toMatchObject({ title: 'PREMIÈRE PARTIE - Le début', paragraphs: [['PREMIÈRE PARTIE - Le début']] });
    expect(parsed.chapters.map((c) => c.title)).not.toContain('Page de titre');
  });

  it('reads an EPUB 3 nav: its toc nav nested by lists, not its page list', () => {
    const nav = `<html xmlns:epub="http://www.idpf.org/2007/ops"><body>
      <nav epub:type="page-list"><ol><li><a href="c1.xhtml#p5">5</a></li></ol></nav>
      <nav epub:type="toc"><h1>Contents</h1><ol>
        <li><a href="p1.xhtml">Part One</a><ol><li><a href="c1.xhtml">One</a></li><li><a href="c1.xhtml#two">Two</a></li></ol></li>
        <li><a href="end.xhtml">Notes</a></li>
      </ol></nav></body></html>`;
    expect(navTocEntries(nav, 'OEBPS/nav.xhtml')).toEqual([
      { path: 'OEBPS/p1.xhtml', title: 'Part One', level: 0 },
      { path: 'OEBPS/c1.xhtml', title: 'One', level: 1 },
      { path: 'OEBPS/c1.xhtml', anchor: 'two', title: 'Two', level: 1 },
      { path: 'OEBPS/end.xhtml', title: 'Notes', level: 0 },
    ]);
  });

  it('reads only the navMap of an NCX, with its depth', () => {
    expect(ncxTocEntries(NCX, 'toc.ncx').map((e) => [e.level, e.title, e.anchor])).toEqual([
      [0, 'Couverture', undefined],
      [0, 'Page de titre', undefined],
      [0, 'Avant-propos', undefined],
      [0, 'PREMIÈRE PARTIE - Le début', undefined],
      [1, '1 - Un matin', undefined],
      [1, '2 - Le soir', 'ch2'],
      [0, 'Notes', undefined],
    ]);
  });

  it("marks where an element's id starts among the paragraphs", () => {
    const { paragraphs, anchors } = xhtmlParagraphs('<p>A.</p><p id="b">B.</p><p>C <span id="mid">D</span>.</p>');
    expect(paragraphs).toEqual(['A.', 'B.', 'C D.']);
    expect(anchors.get('b')).toBe(1);
    expect(anchors.get('mid')).toBe(3);
  });

  it('gives each file its own chapter when the book has no usable table of contents', () => {
    const chapters = buildChapters(
      [
        { path: 'a', heading: 'Eins', paragraphs: [['x']], anchors: new Map() },
        { path: 'b', paragraphs: [], anchors: new Map() },
        { path: 'c', paragraphs: [['y']], anchors: new Map() },
      ],
      [{ path: 'elsewhere', title: 'Nope', level: 0 }],
    );
    expect(chapters).toEqual([{ title: 'Eins', paragraphs: [['x']] }, { title: 'Chapter 2', paragraphs: [['y']] }]);
  });
});

describe('a book imported again keeps its place (LYR-227)', () => {
  const OLD = [
    { title: 'Avant-propos', paragraphs: [['Avant-propos'], ['Il était une fois.']] },
    { title: '15', paragraphs: [['INTRODUCTION'], ['La suite de l’avant-propos.']] },
    { title: 'PREMIÈRE PARTIE - Le début', paragraphs: [['PREMIÈRE PARTIE'], ['Le début']] },
    { title: '1 - Un matin', paragraphs: [['1'], ['Un matin, il pleuvait.']] },
    { title: 'Chapter 5', paragraphs: [['Puis le soleil revint.']] },
  ];

  it('moves a place to the same paragraph in the new chapters, by text or by count', () => {
    const parsed = parseEpub(book());
    const remap = placeRemapper(OLD, parsed.chapters);
    expect(remap({ chapter: 1, paragraph: 1, sentence: 0 })).toEqual({ chapter: 0, paragraph: 3, sentence: 0 });
    expect(remap({ chapter: 4, paragraph: 0 })).toEqual({ chapter: 2, paragraph: 2 });
    const byCount = placeRemapper(OLD.map((c) => ({ paragraphs: c.paragraphs.length })), parsed.chapters);
    expect(byCount({ chapter: 1, paragraph: 1 })).toEqual({ chapter: 0, paragraph: 3 });
    expect(chapterList(parsed.chapters)[2]).toEqual({ title: '1 - Un matin', paragraphs: 4, level: 1 });
  });

  it('rebuilds the text, reading place and word contexts of the same book, and Drive and other devices take the new text', async () => {
    const { useBooks } = await import('../src/store/useBooks');
    const { rebuildBook } = await import('../src/services/rebuildBook');
    const old: Book = {
      id: 'b', title: 'Le Livre', languages: ['French'], format: 'epub', fileHash: 'h', wordCount: 20, importedAt: 1, driveAt: 5,
      chapters: OLD.map((c) => ({ title: c.title, paragraphs: c.paragraphs.length })), position: { chapter: 4, paragraph: 0 },
    };
    useBooks.setState({ books: [old] });
    savedTexts.set('b', { bookId: 'b', chapters: OLD });
    wordStore.setState({
      words: [
        { id: 'w1', contexts: [{ context: 'Puis le soleil revint.', bookId: 'b', bookAt: { chapter: 4, paragraph: 0, sentence: 0 } }, { context: 'a song line' }] },
        { id: 'w2', contexts: [{ context: 'other book', bookId: 'x', bookAt: { chapter: 4, paragraph: 0 } }] },
      ],
    });
    const parsed = parseEpub(book());
    expect(await rebuildBook('b', parsed)).toBe(true);
    const rebuilt = useBooks.getState().books[0];
    expect(rebuilt).toMatchObject({ id: 'b', position: { chapter: 2, paragraph: 2 }, chapters: chapterList(parsed.chapters) });
    expect(savedTexts.get('b')).toEqual({ bookId: 'b', chapters: parsed.chapters });
    expect(wordStore.getState().words[0].contexts[0].bookAt).toEqual({ chapter: 2, paragraph: 2, sentence: 0 });
    expect(wordStore.getState().words[0].contexts[1]).toEqual({ context: 'a song line' });
    expect(wordStore.getState().words[1].contexts[0].bookAt).toEqual({ chapter: 4, paragraph: 0 });
    // Both words in one write, so a book with many saved words doesn't stay on its last percents (LYR-468)
    expect(wordStore.getState().writes).toBe(1);
    // Saved to Drive again, then another device sees newer text and downloads it
    expect(driveWork(rebuilt).text).toBe(true);
    expect(driveWork({ ...rebuilt, driveAt: (rebuilt.textAt ?? 0) + 1 }).text).toBe(false);
    useBooks.setState({ books: [{ ...old, notHere: false }] });
    await useBooks.getState().applyRemoteBooks([{ id: 'b', book: { ...rebuilt, driveAt: (rebuilt.textAt ?? 0) + 1 } }]);
    expect(useBooks.getState().books[0].notHere).toBe(true);
    // The same file a third time changes nothing
    useBooks.setState({ books: [rebuilt] });
    expect(await rebuildBook('b', parsed)).toBe(false);
  });

  it('keeps the rebuilt chapters when another device opened the old book later', () => {
    const base = { id: 'b', title: 'B', languages: ['French'], format: 'epub' as const, fileHash: 'h', wordCount: 1, importedAt: 1 };
    const rebuilt: Book = { ...base, updatedAt: 10, textAt: 10, chapters: [{ title: 'New', paragraphs: 9 }], position: { chapter: 0, paragraph: 3 } };
    const openedLater: Book = { ...base, updatedAt: 20, chapters: [{ title: 'Old', paragraphs: 2 }, { title: 'Old 2', paragraphs: 7 }], position: { chapter: 1, paragraph: 1 } };
    expect(mergeBooks(openedLater, rebuilt)).toMatchObject({ textAt: 10, chapters: [{ title: 'New', paragraphs: 9 }], position: { chapter: 0, paragraph: 3 } });
  });
});

describe('Reimport from its EPUB (LYR-227)', () => {
  const linked: Book = {
    id: 'v', title: 'Mein Titel', author: 'A', languages: ['French'], format: 'epub', fileHash: 'old-hash', wordCount: 1, importedAt: 1,
    versionGroup: 'g', besideVersionId: 'en', hasCover: true, chapters: [{ title: 'Chapter 1', paragraphs: 2 }], position: { chapter: 0, paragraph: 1 },
  };

  it('rebuilds a book from a slightly different file, keeping its title, cover and linked versions, and takes the file as its own', async () => {
    const { useBooks } = await import('../src/store/useBooks');
    const { rebuildBook } = await import('../src/services/rebuildBook');
    useBooks.setState({ books: [linked] });
    savedTexts.set('v', { bookId: 'v', chapters: [{ title: 'Chapter 1', paragraphs: [['Avant-propos'], ['Il était une fois.']] }] });
    // The same book, with a typo fixed in one paragraph
    const files = { ...FILES, 'text/c1b.xhtml': page('<p>Puis le soleil revint enfin.</p>') };
    const parsed = parseEpub(book(files));
    expect(await rebuildBook('v', parsed, 'new-hash')).toBe(true);
    expect(useBooks.getState().books[0]).toMatchObject({
      title: 'Mein Titel', author: 'A', languages: ['French'], versionGroup: 'g', besideVersionId: 'en', hasCover: true, fileHash: 'new-hash',
      chapters: chapterList(parsed.chapters), position: { chapter: 0, paragraph: 1 },
    });
    // Picked again: nothing to rebuild
    expect(await rebuildBook('v', parsed, 'new-hash')).toBe(false);
  });

  it('refuses a file that is another book, leaving the book as it was', async () => {
    const { useBooks } = await import('../src/store/useBooks');
    const { rebuildBook } = await import('../src/services/rebuildBook');
    useBooks.setState({ books: [linked] });
    const oldText = { bookId: 'v', chapters: [{ title: 'Chapter 1', paragraphs: [['Once upon a time.'], ['The end.']] }] };
    savedTexts.set('v', oldText);
    await expect(rebuildBook('v', parseEpub(book()), 'other-hash')).rejects.toThrow(/doesn't look like Mein Titel/);
    expect(useBooks.getState().books[0]).toEqual(linked);
    expect(savedTexts.get('v')).toEqual(oldText);
  });
});
