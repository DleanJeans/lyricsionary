import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { parseEpub, parseEpubInSlices } from '../src/utils/books/epub';
import { setReimportPart, useReimports } from '../src/store/useReimports';

const chapter = (n: number) =>
  `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>C${n}</h1>${Array.from({ length: 400 }, (_, i) => `<p>Phrase numero ${n} ${i}. Elle marche.</p>`).join('')}</body></html>`;

const epub = zipSync({
  'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>'),
  'c.opf': strToU8(
    '<package><metadata><dc:title>T</dc:title><dc:language>fr</dc:language></metadata><manifest>' +
      '<item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/>' +
      '</manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
  ),
  'a.xhtml': strToU8(chapter(1)),
  'b.xhtml': strToU8(chapter(2)),
});

describe('Reimport shows its progress (LYR-361)', () => {
  it('parses in slices to the same book, saying how far it is', async () => {
    let now = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => (now += 100));
    const parts: number[] = [];
    const book = await parseEpubInSlices(epub, (p) => parts.push(p));
    clock.mockRestore();
    expect(book).toEqual(parseEpub(epub));
    expect(parts.length).toBeGreaterThan(5);
    expect(parts).toEqual([...parts].sort((a, b) => a - b));
    expect(parts.every((p) => p >= 0 && p <= 1)).toBe(true);
  });

  it('keeps each book apart, so several run at once', () => {
    setReimportPart('a', 0.5);
    setReimportPart('b', 0.2);
    setReimportPart('a', null);
    expect(useReimports.getState().parts).toEqual({ b: 0.2 });
  });

  it("draws the bar on the card and leaves Import's spinner alone", () => {
    const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');
    const reimport = screen.slice(screen.indexOf('const reimport = async'), screen.indexOf('const open = async'));
    expect(reimport).not.toContain('setBusy');
    expect(screen.match(/<ReimportBar /g)).toHaveLength(3);
  });
});
