import { sidebarRoutes } from '../src/navigation/sidebarOrder';

const names = (r: { name: string }[]) => r.map((x) => x.name);

describe('sidebarRoutes', () => {
  const routes = ['Editor', 'Web', 'Learn', 'Songs', 'Words', 'WordLookup', 'Settings'].map((name) => ({ name }));

  it('orders the wide sidebar Learn, Songs, Words, Editor, Web', () => {
    expect(names(sidebarRoutes(routes)).slice(0, 5)).toEqual(['Learn', 'Songs', 'Words', 'Editor', 'Web']);
  });

  it('keeps hidden routes after the tabs and leaves the input order alone', () => {
    expect(names(sidebarRoutes(routes)).slice(5)).toEqual(['WordLookup', 'Settings']);
    expect(names(routes)[0]).toBe('Editor');
  });
});
