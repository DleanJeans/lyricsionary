import { isLibraryFilter, libraryRouteOf, litTab, SIDEBAR_CHILDREN, tabsOf } from '../src/utils/navTabs';

// LYR-494: one Library, no Songs | Books modes

describe('bar items', () => {
  it('are Library, Learn and Words on phones: Web opens from other screens (LYR-566)', () => {
    expect(tabsOf(false)).toEqual(['Library', 'Learn', 'Words']);
  });

  it('are Learn, Words, Library and Editor under it in the sidebar', () => {
    expect(tabsOf(true)).toEqual(['Learn', 'Words', 'Library', 'Editor', 'Web']);
    expect(SIDEBAR_CHILDREN).toEqual(['Editor']);
  });

  it('light Library on all four lists, and on Editor and Web on phones', () => {
    for (const route of ['Library', 'Songs', 'Books', 'Snippets']) {
      expect(litTab(route, false)).toBe('Library');
      expect(litTab(route, true)).toBe('Library');
    }
    expect(litTab('Editor', false)).toBe('Library');
    expect(litTab('Editor', true)).toBe('Editor');
    expect(litTab('Web', false)).toBe('Library');
    expect(litTab('Web', true)).toBe('Web');
  });

  it('light Learn on the reader', () => {
    expect(litTab('Read', false)).toBe('Learn');
    expect(litTab('Words', false)).toBe('Words');
  });

  it('open the filter picked last', () => {
    expect(libraryRouteOf('all')).toBe('Library');
    expect(libraryRouteOf('snippets')).toBe('Snippets');
    expect(isLibraryFilter('books')).toBe(true);
    expect(isLibraryFilter('Books')).toBe(false);
  });
});
