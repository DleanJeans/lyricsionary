// Wide layout lists the tabs Learn, Songs, Words, Editor, Web; the phone's bottom bar keeps the navigator's order
const SIDEBAR_ORDER = ['Learn', 'BookLearn', 'Read', 'Songs', 'Books', 'Words', 'Editor', 'Web'];
// With every screen listed (LYR-295): Editor under Songs, Read under Books
const ALL_SCREENS_ORDER = ['Learn', 'Words', 'Songs', 'Editor', 'Books', 'Read', 'Web'];

export function sidebarRoutes<T extends { name: string }>(routes: T[], allScreens = false): T[] {
  const order = allScreens ? ALL_SCREENS_ORDER : SIDEBAR_ORDER;
  const rank = (name: string) => {
    const i = order.indexOf(name);
    return i === -1 ? order.length : i;
  };
  return [...routes].sort((a, b) => rank(a.name) - rank(b.name));
}
