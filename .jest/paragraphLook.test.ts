import { canJustifyStyled, gapAfter, gapBefore, paragraphFrame, spanFont, spanOver, splitBySpans, styledFontSize, styledLineRatio, stylesByParagraph } from '../src/utils/books/paragraphLook';

// How the reader draws a book's own formatting (LYR-358)
describe('paragraph look', () => {
  const styles = stylesByParagraph({
    styles: [
      { paragraph: 0, size: 1.7, align: 'center', tight: true },
      { paragraph: 1, size: 1.7, align: 'center' },
      { paragraph: 3, size: 1.3, bold: true },
      { paragraph: 5, box: 'start' },
      { paragraph: 6, box: 'more' },
      { paragraph: 7, box: 'start' },
      { paragraph: 9, align: 'right' },
      { paragraph: 10, align: 'right' },
      { paragraph: 12, inset: true },
    ],
  });

  it('spaces titles, headings and authors', () => {
    expect(gapAfter(styles, 0, 10)).toBe(0);
    expect(gapAfter(styles, 1, 10)).toBe(18);
    expect(gapAfter(styles, 2, 10)).toBe(10);
    expect(gapBefore(styles, 3, 10)).toBe(7);
    expect(gapBefore(styles, 0, 10)).toBe(0);
    expect(gapAfter(styles, 8, 10)).toBe(2.5);
    expect(gapAfter(styles, 9, 10)).toBe(1);
    expect(gapAfter(styles, 10, 10)).toBe(10);
  });

  it('draws one box over the rows of a quote, and the next quote in its own', () => {
    const [a, b, c] = [5, 6, 7].map((p) => paragraphFrame(styles, [p], 10, 18));
    expect(a).toMatchObject({ borderTopWidth: 1, borderLeftWidth: 1, marginBottom: 0, paddingBottom: 10 });
    expect(a.borderBottomWidth).toBeUndefined();
    expect(b.borderTopWidth).toBeUndefined();
    expect(b).toMatchObject({ borderBottomWidth: 1, marginBottom: 14 });
    expect(c).toMatchObject({ borderTopWidth: 1, borderBottomWidth: 1 });
    expect(paragraphFrame(styles, [5, 6], 10, 18)).toMatchObject({ borderTopWidth: 1, borderBottomWidth: 1 });
  });

  it('leaves plain paragraphs as they were', () => {
    expect(paragraphFrame(new Map(), [4], 10, 18)).toEqual({ marginTop: 0, marginBottom: 10 });
    expect(styledFontSize(undefined, 18)).toBe(18);
    expect(styledLineRatio(undefined, 1.6)).toBe(1.6);
    expect(canJustifyStyled(undefined)).toBe(true);
    expect(canJustifyStyled({ paragraph: 9, align: 'right' })).toBe(false);
    expect(spanFont(undefined)).toBeUndefined();
  });

  it('finds the look of a word, and cuts plain text at each change', () => {
    const spans = [{ from: 3, to: 8, italic: true }];
    expect(spanOver(spans, 3, 9)).toBe(spans[0]);
    expect(spanOver(spans, 0, 2)).toBeUndefined();
    expect(splitBySpans([{ text: 'de Corps.', marked: false }], spans)).toEqual([
      { text: 'de ', marked: false, span: undefined },
      { text: 'Corps', marked: false, span: spans[0] },
      { text: '.', marked: false, span: undefined },
    ]);
    expect(spanFont(spans[0])).toEqual({ fontFamily: 'GoogleSans-Italic' });
  });
});
