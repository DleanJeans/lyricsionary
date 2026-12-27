import { readFileSync } from 'node:fs';
import type { Book } from '../src/types';
import { shownVersion } from '../src/utils/books/versions';
import { GRID_GAP, GRID_TILE_MIN_WIDTH, gridColumns, gridTileWidth } from '../src/utils/books/columns';
import { pillsFill } from '../src/utils/navTabs';
import { otherBooksView, parseBooksView, useBooksView } from '../src/utils/books/booksView';

// LYR-243: the Books list as a grid of covers

describe('gridColumns', () => {
  it('shows 2 covers across on a phone', () => {
    expect(gridColumns(340)).toBe(2);
    expect(gridColumns(400)).toBe(2);
  });

  it('fits as many covers as there is room for on a wide screen', () => {
    expect(gridColumns(1000)).toBe(Math.floor((1000 + GRID_GAP) / (GRID_TILE_MIN_WIDTH + GRID_GAP)));
    expect(gridColumns(1000)).toBeGreaterThanOrEqual(5);
  });

  it('starts at 2 before the list is measured', () => {
    expect(gridColumns(0)).toBe(2);
  });
});

describe('gridTileWidth', () => {
  it('splits the width between the columns, less the gaps', () => {
    expect(gridTileWidth(340, 2)).toBe(Math.floor((340 - GRID_GAP) / 2));
    const cols = gridColumns(1000);
    expect(gridTileWidth(1000, cols) * cols + GRID_GAP * (cols - 1)).toBeLessThanOrEqual(1000);
    expect(gridTileWidth(1000, cols)).toBeGreaterThanOrEqual(GRID_TILE_MIN_WIDTH);
  });
});

describe('Books view', () => {
  it('reads a saved grid, and anything else as the list', () => {
    expect(parseBooksView('grid')).toBe('grid');
    expect(parseBooksView('list')).toBe('list');
    expect(parseBooksView(null)).toBe('list');
    expect(parseBooksView('cards')).toBe('list');
  });

  it('switches between list and grid', () => {
    useBooksView.getState().setView('grid');
    expect(useBooksView.getState().view).toBe('grid');
    useBooksView.getState().setView('list');
    expect(useBooksView.getState().view).toBe('list');
  });
});

// LYR-251: one view button, and a smaller filter pills on wide web
describe('Books header', () => {
  it('toggles between list and grid', () => {
    expect(otherBooksView('list')).toBe('grid');
    expect(otherBooksView('grid')).toBe('list');
  });

  it('keeps the Library pills full width except on wide web', () => {
    expect(pillsFill('web', true)).toBe(false);
    expect(pillsFill('web', false)).toBe(true);
    expect(pillsFill('android', true)).toBe(true);
  });
});

// LYR-535: a flag pill switches the tile to that version without opening it
describe('linked versions on a grid tile', () => {
  const group = [{ id: 'fr' }, { id: 'en' }] as Book[];

  it('shows the version read last, or the one picked', () => {
    expect(shownVersion(group).id).toBe('fr');
    expect(shownVersion(group, 'en').id).toBe('en');
    // A picked version since unlinked or deleted
    expect(shownVersion(group, 'de').id).toBe('fr');
  });

  it('switches on a pill tap and opens nothing', () => {
    const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');
    const pills = screen.slice(screen.indexOf('styles.tilePills'), screen.indexOf('const SWITCH_MS'));
    expect(pills).toContain('onPress={() => setPicked(v.id)}');
    expect(pills).not.toContain('onOpen(');
  });
});

describe('the switch on a grid tile', () => {
  it('fades between covers that are all drawn, and fades the text in', () => {
    const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');
    expect(screen).toContain('shown={v.id === book.id}');
    expect(screen).toContain('useFadeOnSwitch(book.id)');
  });
});
