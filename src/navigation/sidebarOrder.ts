// Wide layout lists the tabs Learn, Songs, Words, Editor, Web; the phone's bottom bar keeps the navigator's order
const SIDEBAR_ORDER = ['Learn', 'BookLearn', 'Read', 'Songs', 'Books', 'Words', 'Editor', 'Web'];

export function sidebarRoutes<T extends { name: string }>(routes: T[]): T[] {
  const rank = (name: string) => {
    const i = SIDEBAR_ORDER.indexOf(name);
    return i === -1 ? SIDEBAR_ORDER.length : i;
  };
  return [...routes].sort((a, b) => rank(a.name) - rank(b.name));
}
