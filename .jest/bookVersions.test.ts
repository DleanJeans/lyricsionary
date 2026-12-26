import { readFileSync } from 'fs';
import { resolve } from 'path';
import { alignParagraphs, pairChapters, rowOfParagraph, sentencesPair, singleRows, textRatio } from '../src/utils/books/align';
import { besideVersion, linkBooks, matchVersion, NO_VERSION, unlinkBook, versionsOf } from '../src/utils/books/versions';
import { titleRoomBeside } from '../src/utils/books/readerHeader';
import type { Book, BookChapter } from '../src/types';

// Book versions (LYR-217): linking books as versions of each other and pairing their text

const book = (id: string, extra: Partial<Book> = {}): Book => ({
  id,
  title: id,
  languages: ['German'],
  format: 'epub',
  fileHash: id,
  chapters: [],
  wordCount: 0,
  importedAt: 0,
  position: { chapter: 0, paragraph: 0 },
  ...extra,
});

let n = 0;
const newGroup = () => `g${++n}`;

describe('linking versions', () => {
  it('links two books, and a third joins the same group from either side', () => {
    let books = [book('de'), book('en', { languages: ['English'] }), book('fr', { languages: ['French'] }), book('other')];
    books = linkBooks(books, 'de', 'en', newGroup);
    const group = books.find((b) => b.id === 'de')!.versionGroup;
    expect(group).toBeTruthy();
    expect(books.find((b) => b.id === 'en')!.versionGroup).toBe(group);
    books = linkBooks(books, 'fr', 'en', newGroup);
    expect(versionsOf(books, 'de').map((b) => b.id).sort()).toEqual(['en', 'fr']);
    expect(versionsOf(books, 'other')).toEqual([]);
  });

  it('merges two groups when a book of one is linked to a book of the other', () => {
    let books = [book('a'), book('b'), book('c'), book('d')];
    books = linkBooks(books, 'a', 'b', newGroup);
    books = linkBooks(books, 'c', 'd', newGroup);
    books = linkBooks(books, 'b', 'c', newGroup);
    expect(versionsOf(books, 'a').map((b) => b.id).sort()).toEqual(['b', 'c', 'd']);
  });

  it('unlinking leaves the others linked, and a group of one is dropped', () => {
    let books = [book('a'), book('b'), book('c')];
    books = linkBooks(linkBooks(books, 'a', 'b', newGroup), 'a', 'c', newGroup);
    books = unlinkBook(books, 'c');
    expect(versionsOf(books, 'a').map((b) => b.id)).toEqual(['b']);
    expect(books.find((b) => b.id === 'c')!.versionGroup).toBeUndefined();
    books = unlinkBook(books, 'b');
    expect(books.every((b) => !b.versionGroup)).toBe(true);
  });

  it('shows the version picked beside, else the one opened last, and none when the reader asked for none', () => {
    let books = [book('de'), book('en', { lastOpenedAt: 5 }), book('fr', { lastOpenedAt: 9 })];
    books = linkBooks(linkBooks(books, 'de', 'en', newGroup), 'de', 'fr', newGroup);
    expect(besideVersion(books, 'de')?.id).toBe('fr');
    books = books.map((b) => (b.id === 'de' ? { ...b, besideVersionId: 'en' } : b));
    expect(besideVersion(books, 'de')?.id).toBe('en');
    books = books.map((b) => (b.id === 'de' ? { ...b, besideVersionId: NO_VERSION } : b));
    expect(besideVersion(books, 'de')).toBeUndefined();
  });

  it('forgets a version picked beside once it is unlinked', () => {
    let books = [book('de', { besideVersionId: 'en' }), book('en'), book('fr')];
    books = linkBooks(linkBooks(books, 'de', 'en', newGroup), 'de', 'fr', newGroup);
    books = unlinkBook(books, 'en');
    expect(books.find((b) => b.id === 'de')!.besideVersionId).toBeUndefined();
    expect(besideVersion(books, 'de')?.id).toBe('fr');
  });

  it('leaves room for one more header pill on a book with versions', () => {
    expect(titleRoomBeside(500, 6)).toBe(titleRoomBeside(500) - 50);
  });
});

const de: string[][] = [
  ['Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheueren Ungeziefer verwandelt.'],
  ['»Was ist mit mir geschehen?«, dachte er.', 'Es war kein Traum.'],
  ['Sein Zimmer, ein richtiges, nur etwas zu kleines Menschenzimmer, lag ruhig zwischen den vier wohlbekannten Wänden.'],
  ['Gregors Blick richtete sich dann zum Fenster, und das trübe Wetter machte ihn ganz melancholisch.'],
];
const en: string[][] = [
  ['When Gregor Samsa woke one morning from restless dreams, he found himself changed in his bed into a monstrous vermin.'],
  ['“What has happened to me?” he thought.', 'It was no dream.'],
  ['His room, a proper human room, only rather too small, lay quiet between the four familiar walls.'],
  ['Gregor then turned to look out the window at the dull weather.', 'It made him feel quite sad.'],
];

describe('pairing paragraphs', () => {
  it('pairs paragraphs one to one when the versions match, with sentence lines where they pair', () => {
    const rows = alignParagraphs(de, en, 0.9);
    expect(rows.map((r) => [r.a, r.b])).toEqual([
      [[0], [0]],
      [[1], [1]],
      [[2], [2]],
      [[3], [3]],
    ]);
    expect(rows[1].lines).toBe(true);
    // One sentence in German, two in English: shown as a paragraph pair, not line by line
    expect(rows[3].lines).toBe(false);
  });

  it('matches one paragraph with two when the translation splits it', () => {
    const split = [en[0], en[1], ['His room, a proper human room, only rather too small,'], ['lay quiet between the four familiar walls.'], en[3]];
    const rows = alignParagraphs(de, split, 0.9);
    expect(rows.map((r) => [r.a, r.b])).toEqual([
      [[0], [0]],
      [[1], [1]],
      [[2], [2, 3]],
      [[3], [4]],
    ]);
  });

  it('gives a short paragraph only one version has, like a scene break, a row of its own', () => {
    const extra = [en[0], en[1], ['* * *'], en[2], en[3]];
    const rows = alignParagraphs(de, extra, 0.9);
    expect(rows.flatMap((r) => r.a)).toEqual([0, 1, 2, 3]);
    expect(rows.flatMap((r) => r.b)).toEqual([0, 1, 2, 3, 4]);
    expect(rows.find((r) => r.b.includes(3))!.a).toEqual([2]);
    expect(rows.find((r) => r.b.includes(4))!.a).toEqual([3]);
  });

  it('keeps every paragraph of a long chapter in order', () => {
    const many = Array.from({ length: 400 }, (_, i) => [`Satz Nummer ${i} ist ${'lang '.repeat(i % 7 + 1)}geschrieben.`]);
    const manyEn = Array.from({ length: 400 }, (_, i) => [`Sentence number ${i} is written ${'long '.repeat(i % 7 + 1)}here.`]);
    const rows = alignParagraphs(many, manyEn, 1);
    expect(rows.flatMap((r) => r.a)).toEqual(many.map((_, i) => i));
    expect(rows.flatMap((r) => r.b)).toEqual(manyEn.map((_, i) => i));
  });

  it('handles an empty chapter on either side', () => {
    expect(alignParagraphs([], en).map((r) => r.b)).toEqual([[0], [1], [2], [3]]);
    expect(alignParagraphs(de, []).map((r) => r.a)).toEqual([[0], [1], [2], [3]]);
  });

  it('pairs sentences only when the counts match and the lengths stay in line', () => {
    expect(sentencesPair(['Er schwieg.', 'Dann ging er.'], ['He was silent.', 'Then he left.'], 1)).toBe(true);
    expect(sentencesPair(['Er schwieg.'], ['He was silent.', 'Then he left.'], 1)).toBe(false);
    expect(sentencesPair(['A very long sentence that goes on and on about many things in the room.'], ['Short.'], 1)).toBe(false);
  });

  it('finds the row of each paragraph', () => {
    expect(rowOfParagraph([{ a: [0], b: [0], lines: false }, { a: [], b: [1], lines: false }, { a: [1, 2], b: [2], lines: false }], 3)).toEqual([0, 2, 2]);
    expect(singleRows(2)).toEqual([{ a: [0], b: [], lines: false }, { a: [1], b: [], lines: false }]);
  });
});

describe('pairing chapters', () => {
  const chapter = (title: string, paragraphs: string[][]): BookChapter => ({ title, paragraphs });
  it('pairs chapters in order', () => {
    const a = [chapter('I', de), chapter('II', de), chapter('III', de)];
    const b = [chapter('1', en), chapter('2', en), chapter('3', en)];
    expect(pairChapters(a, b)).toEqual([0, 1, 2]);
    expect(textRatio(a, b)).toBeGreaterThan(0.7);
  });

  it('skips a short chapter only one version has, like a title page', () => {
    const a = [chapter('I', de), chapter('II', de), chapter('III', de)];
    const b = [chapter('Title page', [['The Metamorphosis']]), chapter('1', en), chapter('2', en), chapter('3', en)];
    expect(pairChapters(a, b)).toEqual([1, 2, 3]);
  });
});

// LYR-257: a word in a book read alone still gets its translation from a linked version
describe('the version a book read alone is matched with', () => {
  const linked = (extra: Partial<Book> = {}) => linkBooks(linkBooks([book('de', extra), book('en'), book('fr')], 'de', 'en', newGroup), 'de', 'fr', newGroup);

  it('is the one beside while shown, else the one shown last, else another linked one', () => {
    expect(matchVersion(linked({ besideVersionId: 'fr' }), 'de')?.id).toBe('fr');
    expect(matchVersion(linked({ besideVersionId: NO_VERSION, lastBesideVersionId: 'fr' }), 'de')?.id).toBe('fr');
    expect(matchVersion(linked({ besideVersionId: NO_VERSION }), 'de')?.id).toBe('en');
    expect(matchVersion([book('de')], 'de')).toBeUndefined();
  });

  it('is what the reader loads, matches sentences with and offers in Word Details', () => {
    const reader = readFileSync(resolve(__dirname, '../src/screens/ReadScreen.tsx'), 'utf8');
    expect(reader).toContain('loadBookText(sourceId)');
    expect(reader).toContain('if (!book || !source || !paired)');
    expect(reader).toContain('const shownPaired = paired && !!beside;');
  });
});
