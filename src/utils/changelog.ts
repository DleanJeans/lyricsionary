import { reviewDayLabel } from './reviewLog';

/** A ticket's changes, as scripts/changelog.js writes them from the commit messages (LYR-644) */
export interface ChangelogEntry {
  code: string;
  /** When its latest change was committed */
  at: number;
  /** Newest first; `area` is the screen or element it's about, or empty */
  changes: { area: string; text: string }[];
}

export type ChangelogRow = { key: string; day: string } | { key: string; entry: ChangelogEntry };

/** The list's rows: a heading for each day, then its tickets. Entries come newest first. Without ticket codes on the
 * cards, one commit for two tickets would read as the same card twice, so only the first is kept */
export function changelogRows(entries: ChangelogEntry[], now = Date.now(), codes = true): ChangelogRow[] {
  const rows: ChangelogRow[] = [];
  let last = '';
  let changes = '';
  for (const entry of entries) {
    const same = changes;
    changes = JSON.stringify(entry.changes);
    if (!codes && changes === same) continue;
    const day = reviewDayLabel(entry.at, now);
    if (day !== last) rows.push({ key: `${day} ${entry.code}`, day });
    last = day;
    rows.push({ key: entry.code, entry });
  }
  return rows;
}
