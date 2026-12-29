import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  View: ({ children }: { children?: React.ReactNode }) => React.createElement('div', null, children),
  ScrollView: ({ children }: { children?: React.ReactNode }) => React.createElement('main', null, children),
}));

// The page's own ScrollView, without the glass header's animations (LYR-566)
vi.mock('../src/components/GlassHeader', () => ({
  GlassScroll: ({ children }: { children?: React.ReactNode }) => React.createElement('main', null, children),
}));

// Only the iPhone's own part of a full page screenshot (LYR-628)
vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

import ReaderList from '../src/components/ReaderList';
import { moreRows, openingRows, pageChars, rowLengths, rowsOnPage, rowsToKeep } from '../src/utils/books/pageOpen';
import { singleRows } from '../src/utils/books/align';

const paragraphs = Array.from({ length: 106 }, (_, i) => [`Paragraph ${i}. ${'word '.repeat(100)}`]);
const rows = singleRows(paragraphs.length);
const lengths = rowLengths(rows, paragraphs);
const page = 800;

describe('the reader opens at the reading place (LYR-338)', () => {
  // What the screen draws first, before anything is scrolled
  const firstDrawn = (openAt: number) =>
    renderToStaticMarkup(
      React.createElement(ReaderList, {
        rows,
        lengths,
        page,
        openAt,
        extraData: null,
        onOpened: () => {},
        onRowsShown: () => {},
        // As ReadScreen's renderRowItem: the end of the chapter comes with its last row
        renderItem: ({ item, index }) =>
          React.createElement(React.Fragment, null, React.createElement('p', null, `row ${item.a[0]};`), index === rows.length - 1 && React.createElement('a', null, 'Next chapter')),
      }),
    );

  it('draws the paragraph it was left at first, without the ones above it or the next chapter', () => {
    const html = firstDrawn(40);
    expect(html.indexOf('row 40;')).toBeGreaterThan(-1);
    expect(html).not.toContain('row 39;');
    expect(html).not.toContain('row 0;');
    expect(html).not.toContain('Next chapter');
    expect(html.match(/row /g)!.length).toBeLessThan(4);
  });

  it('shows the next chapter with the last paragraph, and fills the page with the ones before it', () => {
    const html = firstDrawn(105);
    expect(html).toMatch(/row 104;.*row 105;.*Next chapter/);
  });
});

describe('the rows the reader draws (LYR-338)', () => {
  it('opens with a page of text, however long the paragraphs', () => {
    expect(openingRows([100, 100, 900, 100], 0, 300)).toEqual({ first: 0, last: 2 });
    expect(openingRows([900, 900, 900], 1, 300)).toEqual({ first: 1, last: 1 });
    expect(openingRows([900, 100, 100], 2, 300)).toEqual({ first: 0, last: 2 });
    expect(openingRows([], 0, 300)).toEqual({ first: 0, last: -1 });
    expect(openingRows([100], 9, 300)).toEqual({ first: 0, last: 0 });
  });

  it('adds a page at a time and stops at the ends of the chapter', () => {
    const drawn = { first: 40, last: 41 };
    expect(moreRows(drawn, lengths, page, 'below')).toEqual({ first: 40, last: 43 });
    expect(moreRows(drawn, lengths, page, 'above')).toEqual({ first: 38, last: 41 });
    expect(moreRows({ first: 0, last: 105 }, lengths, page, 'below')).toEqual({ first: 0, last: 105 });
  });

  it('counts a row as on the page once a tenth of it shows', () => {
    const heights = [500, 500, 500];
    expect(rowsOnPage(heights, { first: 0, last: 2 }, 0, 0, 520)).toEqual([0]);
    expect(rowsOnPage(heights, { first: 0, last: 2 }, 0, 460, 600)).toEqual([1, 2]);
    // Rows above that aren't drawn yet take no room
    expect(rowsOnPage(heights, { first: 1, last: 2 }, 0, 0, 500)).toEqual([1]);
  });

  it('keeps rows near the screen drawn, and rows that join at the end', () => {
    const heights = Array.from({ length: 40 }, () => 100);
    const all = { first: 0, last: Infinity };
    expect(rowsToKeep(all, heights, { first: 0, last: 5 }, 0, 0, 100)).toBe(all);
    const kept = rowsToKeep(all, heights, { first: 0, last: 39 }, 0, 2000, 100);
    expect(kept.first).toBeGreaterThan(0);
    expect(kept.first).toBeLessThan(20);
    expect(kept.last).toBeGreaterThan(20);
    // A small scroll changes nothing
    expect(rowsToKeep(kept, heights, { first: 0, last: 39 }, 0, 2080, 100)).toBe(kept);
  });

  it('guesses more text for a bigger page or smaller letters', () => {
    expect(pageChars(400, 860, 18)).toBeGreaterThan(pageChars(400, 860, 24));
    expect(pageChars(400, 860, 18)).toBeGreaterThan(pageChars(400, 430, 18));
  });
});
