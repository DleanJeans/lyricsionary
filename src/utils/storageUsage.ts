/** How much room saved data takes, by kind, from AsyncStorage's keys and values */

import { KNOWN_LOOKUP_KEYS } from './knownLookups';

export interface UsageGroup {
  label: string;
  bytes: number;
}

const PREFIX = '@lyricsionary_';

// Which kind each key belongs to; keys not listed count as settings and other
const GROUPS: { label: string; keys: string[] }[] = [
  { label: 'Songs', keys: ['songs'] },
  { label: 'Words', keys: ['words'] },
  { label: 'Known words', keys: ['known_lists', 'known_batches', 'vocab_results'] },
  { label: 'Snippets', keys: ['snippets'] },
  { label: 'Writing', keys: ['write_entries'] },
  { label: 'Activity', keys: ['activity', 'level_history'] },
  { label: 'Cache', keys: ['synced_lyrics', 'preloaded_ipa', ...KNOWN_LOOKUP_KEYS.map((k) => k.slice(PREFIX.length)), 'perf_log', 'scroll_positions', 'sync_state', 'last_crash', 'book_ratings'] },
];
const OTHER = 'Settings and other';

/** Bytes a string takes as UTF-8 */
export function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      // A surrogate pair is one 4-byte character
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/** The app's stored data by kind, largest first, without empty kinds */
export function storageUsage(entries: readonly (readonly [string, string | null])[]): { total: number; groups: UsageGroup[] } {
  const byLabel = new Map<string, number>();
  for (const [key, value] of entries) {
    if (!key.startsWith(PREFIX) || value === null) continue;
    const name = key.slice(PREFIX.length);
    const label = GROUPS.find((g) => g.keys.includes(name))?.label ?? OTHER;
    byLabel.set(label, (byLabel.get(label) ?? 0) + utf8Bytes(key) + utf8Bytes(value));
  }
  const groups = [...byLabel].map(([label, bytes]) => ({ label, bytes })).filter((g) => g.bytes > 0).sort((a, b) => b.bytes - a.bytes);
  return { total: groups.reduce((sum, g) => sum + g.bytes, 0), groups };
}

/** e.g. 12.4 MB, 830 KB, 512 B */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
