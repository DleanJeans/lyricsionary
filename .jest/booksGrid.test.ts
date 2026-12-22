import { GRID_GAP, GRID_TILE_MIN_WIDTH, gridColumns, gridTileWidth } from '../src/utils/books/columns';
import { modeSwitchFills } from '../src/utils/appMode';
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

// LYR-251: one view button, and a smaller Songs | Books switch on wide web
describe('Books header', () => {
  it('toggles between list and grid', () => {
    expect(otherBooksView('list')).toBe('grid');
    expect(otherBooksView('grid')).toBe('list');
  });

  it('keeps the Songs | Books switch full width except on wide web', () => {
    expect(modeSwitchFills('web', true)).toBe(false);
    expect(modeSwitchFills('web', false)).toBe(true);
    expect(modeSwitchFills('android', true)).toBe(true);
  });
});
