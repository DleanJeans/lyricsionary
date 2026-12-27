import { strToU8, zipSync } from 'fflate';
import { resplitBookText, splitAfterEtc, splitSentences, trimRunOnContext } from '../src/utils/books/sentences';
import { countBookWords, EpubError, hashBytes, parseEpub, resolvePath, xhtmlParagraphs } from '../src/utils/books/epub';
import { counterpartTab, modeOfTab, tabInMode } from '../src/utils/appMode';
import { wordsToPreload } from '../src/hooks/useBookPreload';
import { bookLineIndex, sentencePlace } from '../src/utils/books/place';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'book-1' }));
const savedTexts = new Map<string, unknown>();
vi.mock('../src/services/bookText', () => ({
  saveBookText: async (text: { bookId: string }) => void savedTexts.set(text.bookId, text),
  loadBookText: async (id: string) => savedTexts.get(id) ?? null,
  deleteBookFileRef: async () => {},
  deleteBookText: async (id: string) => void savedTexts.delete(id),
  pickBookFile: async () => null,
}));
const savedCovers = new Map<string, string>();
vi.mock('../src/services/bookCover', () => ({
  saveBookCover: async (id: string, cover: string) => void savedCovers.set(id, cover),
  loadBookCover: async (id: string) => savedCovers.get(id) ?? null,
  deleteBookCover: async (id: string) => void savedCovers.delete(id),
}));

// Books mode, Phase 1 (LYR-187)
describe('splitSentences', () => {
  it('splits at end marks followed by a capital, keeping closing quotes with their sentence', () => {
    expect(splitSentences('»Was ist mit mir geschehen?«, dachte er. Es war kein Traum.', 'German')).toEqual([
      '»Was ist mit mir geschehen?«, dachte er.',
      'Es war kein Traum.',
    ]);
    expect(splitSentences('“Where are you?” she asked. Nobody answered!', 'English')).toEqual([
      '“Where are you?” she asked.',
      'Nobody answered!',
    ]);
  });

  it("doesn't split after abbreviations, initials or numbers in a list", () => {
    expect(splitSentences('Er kaufte z.B. Brot. Dann ging er.', 'German')).toEqual(['Er kaufte z.B. Brot.', 'Dann ging er.']);
    expect(splitSentences('Dr. Smith met J. R. Tolkien. They talked.', 'English')).toEqual(['Dr. Smith met J. R. Tolkien.', 'They talked.']);
    expect(splitSentences('M. Dupont est là. Il attend.', 'French')).toEqual(['M. Dupont est là.', 'Il attend.']);
  });

  it('ends a sentence at "etc." when a capital follows, and not otherwise', () => {
    expect(splitSentences('La ligne de conduite à adopter, etc. Rappelez-vous un jour.', 'French')).toEqual(['La ligne de conduite à adopter, etc.', 'Rappelez-vous un jour.']);
    expect(splitSentences('Des pommes (etc.) « Voilà », dit-il.', 'French')).toEqual(['Des pommes (etc.)', '« Voilà », dit-il.']);
    expect(splitSentences('Des pommes, etc. et des poires.', 'French')).toEqual(['Des pommes, etc. et des poires.']);
    expect(splitSentences('Brot, Käse usw. Dann ging er.', 'German')).toEqual(['Brot, Käse usw.', 'Dann ging er.']);
  });

  it('cuts apart run-on sentences in books and contexts saved before', () => {
    const text = { bookId: 'b', chapters: [{ title: 't', paragraphs: [['A, etc. Rappelez-vous.', 'Fin.']] }] };
    expect(resplitBookText(text).chapters[0].paragraphs[0]).toEqual(['A, etc.', 'Rappelez-vous.', 'Fin.']);
    const context = { context: 'Un jour, etc. Rappelez-vous un jour.', bookId: 'b', occurrence: 2, translation: 'x', bookAt: { chapter: 0, paragraph: 0, sentence: 3 } };
    expect(trimRunOnContext(context, 'jour')).toEqual({ ...context, context: 'Rappelez-vous un jour.', occurrence: 1, bookAt: { chapter: 0, paragraph: 0, sentence: 4 } });
    const song = { context: 'a, etc. Rappelez-vous' };
    expect(trimRunOnContext(song, 'Rappelez-vous')).toBe(song);
  });

  it('splits Chinese and Japanese at their own end marks, and keeps a paragraph without one whole', () => {
    expect(splitSentences('我很好。你呢？', 'Chinese')).toEqual(['我很好。', '你呢？']);
    expect(splitSentences('a line with no end', 'English')).toEqual(['a line with no end']);
    expect(splitSentences('   ', 'English')).toEqual([]);
  });
});

const CONTAINER = `<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
const OPF = `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Die Verwandlung</dc:title>
    <dc:creator>Franz Kafka</dc:creator>
    <dc:language>de-DE</dc:language>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="css" href="style.css" media-type="text/css"/>
  </manifest>
  <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`;
const NAV = `<html xmlns="http://www.w3.org/1999/xhtml"><body><nav epub:type="toc"><ol>
  <li><a href="text/ch1.xhtml">I</a></li><li><a href="text/ch2.xhtml#start">II</a></li></ol></nav></body></html>`;
const CH1 = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title><style>p{}</style></head><body>
  <h1>Erstes Kapitel</h1>
  <p>Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheueren Ungeziefer verwandelt.<sup><a epub:type="noteref" href="#n1">1</a></sup> Er lag auf seinem Rücken.</p>
  <p>»Was ist mit mir geschehen?«, dachte er. Es war kein&#160;Traum.</p>
</body></html>`;
const CH2 = `<html><body><div><p>Gregors Blick richtete sich dann zum Fenster.</p></div></body></html>`;

const epub = (extra: Record<string, Uint8Array> = {}) =>
  zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(CONTAINER),
    'OEBPS/content.opf': strToU8(OPF),
    'OEBPS/nav.xhtml': strToU8(NAV),
    'OEBPS/text/ch1.xhtml': strToU8(CH1),
    'OEBPS/text/ch2.xhtml': strToU8(CH2),
    ...extra,
  });

describe('parseEpub', () => {
  it("reads the title, author, language and each chapter's paragraphs as sentences, titled from the table of contents", () => {
    const book = parseEpub(epub());
    expect(book.title).toBe('Die Verwandlung');
    expect(book.author).toBe('Franz Kafka');
    expect(book.language).toBe('German');
    expect(book.chapters.map((c) => c.title)).toEqual(['I', 'II']);
    expect(book.chapters[0].paragraphs).toEqual([
      ['Erstes Kapitel'],
      [
        'Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheueren Ungeziefer verwandelt.',
        'Er lag auf seinem Rücken.',
      ],
      ['»Was ist mit mir geschehen?«, dachte er.', 'Es war kein Traum.'],
    ]);
    expect(book.chapters[1].paragraphs).toEqual([['Gregors Blick richtete sich dann zum Fenster.']]);
    expect(countBookWords(book.chapters)).toEqual({ sentences: 6, words: 45 });
  });

  it('tells apart a file that is no EPUB and one locked to another reader', () => {
    expect(() => parseEpub(strToU8('not a zip'))).toThrow(EpubError);
    const locked = epub({
      'META-INF/encryption.xml': strToU8('<encryption><EncryptedData><CipherData><CipherReference URI="OEBPS/text/ch1.xhtml"/></CipherData></EncryptedData></encryption>'),
    });
    expect(() => parseEpub(locked)).toThrow(/DRM/);
  });

  it('resolves paths inside the zip and hashes the same file the same way', () => {
    expect(resolvePath('OEBPS/content.opf', 'text/ch1.xhtml')).toBe('OEBPS/text/ch1.xhtml');
    expect(resolvePath('OEBPS/text/nav.xhtml', '../images/a.png#x')).toBe('OEBPS/images/a.png');
    expect(hashBytes(epub())).toBe(hashBytes(epub()));
  });

  it('finds the cover however the EPUB names it, and keeps big ones', () => {
    const png = new Uint8Array(300_000).fill(7);
    const withOpf = (items: string, extra = '') =>
      epub({ 'OEBPS/content.opf': strToU8(OPF.replace('<item id="css"', `${items}<item id="css"`).replace('</package>', `${extra}</package>`)), 'OEBPS/images/front.png': png });
    // EPUB 3 cover-image, over the old 120 KB cap
    const v3 = parseEpub(withOpf('<item id="i" href="images/front.png" media-type="image/png" properties="cover-image"/>'));
    expect(v3.cover?.startsWith('data:image/png;base64,')).toBe(true);
    // EPUB 2 guide: a cover page around the picture
    const page = '<html><body><div><img src="../images/front.png" alt=""/></div></body></html>';
    const guide = parseEpub(
      epub({
        'OEBPS/content.opf': strToU8(
          OPF.replace('<item id="css"', '<item id="cp" href="text/cover.xhtml" media-type="application/xhtml+xml"/><item id="im" href="images/front.png" media-type="image/png"/><item id="css"').replace(
            '</package>',
            '<guide><reference type="cover" href="text/cover.xhtml"/></guide></package>',
          ),
        ),
        'OEBPS/text/cover.xhtml': strToU8(page),
        'OEBPS/images/front.png': png,
      }),
    );
    expect(guide.cover).toBe(v3.cover);
    // No declaration: a picture named cover, then the first picture
    expect(parseEpub(withOpf('<item id="i" href="images/front.png" media-type="image/png"/>')).cover).toBe(v3.cover);
    expect(parseEpub(epub()).cover).toBeUndefined();
  });

  it('keeps a heading and leaves out scripts and styles', () => {
    expect(xhtmlParagraphs('<h2>Title</h2><script>x()</script><p>One <i>two</i>.</p>')).toMatchObject({ heading: 'Title', paragraphs: ['Title', 'One two.'] });
  });
});

describe('Books mode tabs', () => {
  it('shows Songs, Learn and Editor only in Songs mode, and Books and the reader only in Books mode', () => {
    expect(['Editor', 'Web', 'Learn', 'Songs', 'Words', 'Books', 'Read'].filter((t) => tabInMode(t, 'songs'))).toEqual(['Editor', 'Web', 'Learn', 'Songs', 'Words']);
    expect(['Editor', 'Web', 'Learn', 'Songs', 'Words', 'Books', 'Read'].filter((t) => tabInMode(t, 'books'))).toEqual(['Web', 'Words', 'Books', 'Read']);
  });

  it('swaps a tab for its counterpart in the other mode, and leaves shared tabs alone', () => {
    expect(counterpartTab('Learn', 'books')).toBe('Read');
    expect(counterpartTab('Songs', 'books')).toBe('Books');
    expect(counterpartTab('Read', 'songs')).toBe('Learn');
    expect(counterpartTab('Words', 'books')).toBeUndefined();
    expect(modeOfTab('Books')).toBe('books');
    expect(modeOfTab('Songs')).toBe('songs');
    expect(modeOfTab('Words')).toBeUndefined();
  });
});

describe('the reader', () => {
  it('preloads each unsaved word once, in reading order, skipping saved words and numbers', () => {
    const words = wordsToPreload([['Es war kein Traum.', 'Kein Traum, 1915!'], ['Es regnet.']], (w) => w === 'war', () => false);
    expect(words).toEqual(['Es', 'kein', 'Traum', 'regnet']);
  });

  it('numbers sentences uniquely in a chapter and keeps their place for a context', () => {
    expect(bookLineIndex(3, 2)).toBe(3002);
    expect(sentencePlace(1, 3, 2)).toEqual({ chapter: 1, paragraph: 3, sentence: 2 });
  });
});

describe('the books store', () => {
  it('saves an imported book with its text apart, and tracks how far it has been read', async () => {
    const { useBooks, bookProgress } = await import('../src/store/useBooks');
    const parsed = parseEpub(epub());
    const book = await useBooks.getState().addBook(parsed, { title: 'Die Verwandlung', languages: ['German'], fileHash: 'h' });
    expect(book).toMatchObject({ id: 'book-1', title: 'Die Verwandlung', languages: ['German'], wordCount: 45 });
    expect(book.chapters).toEqual([{ title: 'I', paragraphs: 3 }, { title: 'II', paragraphs: 1 }]);
    expect(savedTexts.get('book-1')).toEqual({ bookId: 'book-1', chapters: parsed.chapters });
    useBooks.getState().setPosition('book-1', { chapter: 0, paragraph: 2 });
    expect(bookProgress(useBooks.getState().books[0])).toBe(0.5);
    useBooks.getState().setAppMode('books');
    expect(useBooks.getState().appMode).toBe('books');
    await useBooks.getState().deleteBook('book-1');
    expect(useBooks.getState().books).toEqual([]);
    expect(savedTexts.has('book-1')).toBe(false);
  });

  it('stores a cover apart from the book record, and removes it with the book', async () => {
    const { useBooks } = await import('../src/store/useBooks');
    const parsed = { ...parseEpub(epub()), cover: 'data:image/png;base64,AAAA' };
    const book = await useBooks.getState().addBook(parsed, { title: 'T', languages: ['German'], fileHash: 'c' });
    expect(book.cover).toBeUndefined();
    expect(book.hasCover).toBe(true);
    expect(savedCovers.get('book-1')).toBe('data:image/png;base64,AAAA');
    await useBooks.getState().setCover('book-1', 'data:image/png;base64,BBBB');
    expect(savedCovers.get('book-1')).toBe('data:image/png;base64,BBBB');
    expect(useBooks.getState().books[0].coverAt).toBeGreaterThan(0);
    expect(useBooks.getState().books).toHaveLength(1);
    await useBooks.getState().deleteBook('book-1');
    expect(savedCovers.has('book-1')).toBe(false);
  });
});

describe('cutting a stored sentence after "etc."', () => {
  it('cuts after each of the abbreviations and leaves other sentences whole', () => {
    expect(splitAfterEtc('Äpfel usw. Dann gehen wir.')).toEqual(['Äpfel usw.', 'Dann gehen wir.']);
    expect(splitAfterEtc('Mele ecc. Poi andiamo.')).toEqual(['Mele ecc.', 'Poi andiamo.']);
    expect(splitAfterEtc('Etc. Puis on part.')).toEqual(['Etc.', 'Puis on part.']);
    expect(splitAfterEtc('Il part. Elle reste.')).toEqual(['Il part. Elle reste.']);
  });
});
