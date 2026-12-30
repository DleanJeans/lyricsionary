import ids from '../data/planeIds.json';

const ISSUES = 'https://app.plane.so/lyricsionary/projects/643f8fa7-2f49-47cc-a3f2-fe46bcd1d3b9/issues';

/** Where a ticket opens in Plane. A ticket not yet in planeIds.json gets the link by its code, which the Plane app
 * on a phone opens without going to the ticket */
export function planeUrl(code: string): string {
  const id = (ids as Record<string, string>)[code.replace('LYR-', '')];
  return id ? `${ISSUES}/${id}` : `${ISSUES}/?workItem=${code}`;
}
