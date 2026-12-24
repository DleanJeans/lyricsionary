import { formatBytes } from './storageUsage';

export interface SyncProgressLike {
  phase: 'checking' | 'downloading' | 'uploading';
  done: number;
  total: number;
}

/** The sync's percent (null while there's nothing to count yet) and the line under its bar */
export function describeSyncProgress(progress: SyncProgressLike | null): { percent: number | null; text: string } {
  if (!progress || progress.phase === 'checking' || progress.total <= 0) return { percent: null, text: 'Checking for changes…' };
  const percent = Math.min(100, Math.floor((progress.done / progress.total) * 100));
  if (progress.phase === 'downloading') {
    return { percent, text: `Downloading ${progress.done.toLocaleString('en-US')} of ${progress.total.toLocaleString('en-US')} · ${percent}%` };
  }
  return { percent, text: `Uploading ${formatBytes(progress.done)} of ${formatBytes(progress.total)} · ${percent}%` };
}
