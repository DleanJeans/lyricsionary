import { sidebarRoutes } from '../src/navigation/sidebarOrder';
import { SIDEBAR_CHILDREN, sidebarShowsAllScreens, tabInSidebar } from '../src/utils/appMode';

const tabs = ['Editor', 'Learn', 'Songs', 'Books', 'BookLearn', 'Read', 'Words', 'WordLookup'].map((name) => ({ name }));
const listed = (mode: 'songs' | 'books', all: boolean) =>
  sidebarRoutes(tabs, all).map((t) => t.name).filter((n) => n !== 'WordLookup' && tabInSidebar(n, mode, all));

describe('wide web sidebar with every screen (LYR-295)', () => {
  it('lists Learn, Words, Songs, Editor, Books, Read in both modes', () => {
    for (const mode of ['songs', 'books'] as const) {
      expect(listed(mode, true)).toEqual(['Learn', 'Words', 'Songs', 'Editor', 'Books', 'Read']);
    }
    expect(SIDEBAR_CHILDREN).toEqual(['Editor', 'Read']);
  });

  it('is only wide web; elsewhere each mode keeps its own tabs', () => {
    expect(sidebarShowsAllScreens('web', true)).toBe(true);
    expect(sidebarShowsAllScreens('web', false)).toBe(false);
    expect(sidebarShowsAllScreens('android', true)).toBe(false);
    expect(listed('songs', false)).toEqual(['Learn', 'Songs', 'Words', 'Editor']);
    expect(listed('books', false)).toEqual(['BookLearn', 'Read', 'Books', 'Words']);
  });
});
