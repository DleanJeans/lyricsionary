/** How long a deleted word can be brought back: in the web table row's Undo (LYR-188), and in the phone's toast */
export const ROW_UNDO_MS = 7000;
export const TOAST_UNDO_MS = 5000;
/** The row folds away this long once its wait ends, before the word is deleted */
export const ROW_FOLD_MS = 350;

/** Web's Words table shows Undo in the deleted word's own row instead of a toast; phones keep the toast */
export function usesRowUndo(tableRow: boolean, os: string): boolean {
  return tableRow && os === 'web';
}

export interface DeleteTimers {
  /** Starts the wait before id is deleted for good; false when it's already waiting */
  start(id: string, ms: number): boolean;
  /** Stops the clock, e.g. while the pointer is on the row; the time left is kept */
  pause(id: string): void;
  resume(id: string): void;
  /** Undo: the word is kept. False when it wasn't waiting */
  cancel(id: string): boolean;
  /** Deletes every waiting word now, e.g. when the screen is left */
  flush(): void;
  has(id: string): boolean;
  /** Milliseconds left before id is deleted, or 0 when it isn't waiting */
  left(id: string): number;
}

/** The waits of deleted words that can still be undone; onExpire deletes the word for good */
export function createDeleteTimers(onExpire: (id: string, immediate: boolean) => void, now: () => number = Date.now): DeleteTimers {
  const timers = new Map<string, { left: number; startedAt: number | null; handle?: ReturnType<typeof setTimeout> }>();
  const run = (id: string) => {
    const t = timers.get(id)!;
    t.startedAt = now();
    t.handle = setTimeout(() => {
      timers.delete(id);
      onExpire(id, false);
    }, Math.max(0, t.left));
  };
  return {
    start(id, ms) {
      if (timers.has(id)) return false;
      timers.set(id, { left: ms, startedAt: null });
      run(id);
      return true;
    },
    pause(id) {
      const t = timers.get(id);
      if (!t || t.startedAt === null) return;
      clearTimeout(t.handle);
      t.left -= now() - t.startedAt;
      t.startedAt = null;
    },
    resume(id) {
      const t = timers.get(id);
      if (!t || t.startedAt !== null) return;
      run(id);
    },
    cancel(id) {
      const t = timers.get(id);
      if (!t) return false;
      clearTimeout(t.handle);
      timers.delete(id);
      return true;
    },
    flush() {
      for (const [id, t] of [...timers]) {
        clearTimeout(t.handle);
        timers.delete(id);
        onExpire(id, true);
      }
    },
    has: (id) => timers.has(id),
    left(id) {
      const t = timers.get(id);
      if (!t) return 0;
      return Math.max(0, t.startedAt === null ? t.left : t.left - (now() - t.startedAt));
    },
  };
}

/** Ctrl+Z or Cmd+Z outside a text box: undoes the latest delete (a text box keeps its own undo) */
export function isUndoShortcut(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean; target?: unknown }): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return false;
  const el = e.target as { tagName?: string; isContentEditable?: boolean } | null | undefined;
  const tag = el?.tagName?.toUpperCase();
  return !(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable);
}
