import { readFileSync } from 'node:fs';
import { chapterEnd } from '../src/utils/books/chapterEnd';

// The end of a chapter in Read is a quiet text link, not a full-width purple button (LYR-239)

describe('chapter end', () => {
  it('links to the next chapter with its full title', () => {
    expect(chapterEnd(0, 12, "2 - Pourquoi les parties s'amalgament")).toEqual({ kind: 'next', title: "2 - Pourquoi les parties s'amalgament" });
  });
  it('names the chapter by number when it has no title', () => {
    expect(chapterEnd(3, 12, undefined)).toEqual({ kind: 'next', title: 'Chapter 5' });
    expect(chapterEnd(3, 12, '  ')).toEqual({ kind: 'next', title: 'Chapter 5' });
  });
  it('shows the end on the last chapter', () => {
    expect(chapterEnd(11, 12, 'x')).toEqual({ kind: 'end' });
    expect(chapterEnd(0, 1)).toEqual({ kind: 'end' });
  });
});

describe('Read screen footer', () => {
  const screen = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
  const link = readFileSync('src/components/ChapterEndLink.tsx', 'utf8');
  it('uses the text link under both the single page and the split (LYR-229)', () => {
    expect(screen.match(/<ReaderList\n/g)?.length).toBe(2);
    expect(screen.match(/empty=\{endLink\}/g)?.length).toBe(2);
    expect(screen).not.toMatch(/styles\.nextChapter/);
  });
  it('is drawn with the last paragraph, never under the paragraphs drawn so far (LYR-338)', () => {
    expect(screen).not.toMatch(/ListFooterComponent=\{<ChapterEndLink/);
    expect(screen).toMatch(/info\.index === rowsRef\.current\.length - 1 && endLinkRef\.current/);
  });
  it('is a light purple link, not a filled purple button, and never cuts the title', () => {
    expect(link).toMatch(/color: Colors\.primaryLight/);
    expect(link).not.toMatch(/backgroundColor: Colors\.primary/);
    expect(link).not.toMatch(/numberOfLines|ellipsizeMode/);
  });
});
