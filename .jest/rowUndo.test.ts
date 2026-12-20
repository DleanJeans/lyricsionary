import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { createDeleteTimers, isUndoShortcut, ROW_UNDO_MS, TOAST_UNDO_MS, usesRowUndo } from '../src/utils/pendingDelete';

// LYR-188: web's Words table shows Undo in the deleted word's row, with a wait that hover pauses
describe('usesRowUndo', () => {
  it('is only for web table rows; phones and narrow lists keep the toast', () => {
    expect(usesRowUndo(true, 'web')).toBe(true);
    expect(usesRowUndo(false, 'web')).toBe(false);
    expect(usesRowUndo(true, 'android')).toBe(false);
    expect(ROW_UNDO_MS).toBeGreaterThan(TOAST_UNDO_MS);
  });
});

describe('createDeleteTimers', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('deletes once the wait ends, and not before', () => {
    const onExpire = vi.fn();
    const timers = createDeleteTimers(onExpire);
    expect(timers.start('a', 7000)).toBe(true);
    expect(timers.start('a', 7000)).toBe(false);
    vi.advanceTimersByTime(6999);
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledWith('a');
    expect(timers.has('a')).toBe(false);
  });

  it('undo keeps the word', () => {
    const onExpire = vi.fn();
    const timers = createDeleteTimers(onExpire);
    timers.start('a', 7000);
    expect(timers.cancel('a')).toBe(true);
    vi.advanceTimersByTime(10000);
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('pausing keeps the time left until resumed', () => {
    const onExpire = vi.fn();
    const timers = createDeleteTimers(onExpire);
    timers.start('a', 7000);
    vi.advanceTimersByTime(3000);
    timers.pause('a');
    expect(timers.left('a')).toBe(4000);
    vi.advanceTimersByTime(60000);
    expect(onExpire).not.toHaveBeenCalled();
    timers.resume('a');
    vi.advanceTimersByTime(3999);
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('flush deletes every waiting word at once', () => {
    const onExpire = vi.fn();
    const timers = createDeleteTimers(onExpire);
    timers.start('a', 7000);
    timers.start('b', 7000);
    timers.pause('b');
    timers.flush();
    expect(onExpire.mock.calls.map((c) => c[0])).toEqual(['a', 'b']);
    vi.advanceTimersByTime(10000);
    expect(onExpire).toHaveBeenCalledTimes(2);
  });
});

describe('isUndoShortcut', () => {
  it('takes Ctrl+Z and Cmd+Z, but not in a text box or with Shift', () => {
    expect(isUndoShortcut({ key: 'z', ctrlKey: true, target: { tagName: 'DIV' } })).toBe(true);
    expect(isUndoShortcut({ key: 'Z', metaKey: true })).toBe(true);
    expect(isUndoShortcut({ key: 'z', ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isUndoShortcut({ key: 'z' })).toBe(false);
    expect(isUndoShortcut({ key: 'z', ctrlKey: true, target: { tagName: 'INPUT' } })).toBe(false);
    expect(isUndoShortcut({ key: 'z', ctrlKey: true, target: { tagName: 'DIV', isContentEditable: true } })).toBe(false);
  });
});

describe('Words screen wiring', () => {
  const screen = readFileSync(join(__dirname, '../src/screens/WordsScreen.tsx'), 'utf8');
  it('gives table rows their own Undo and keeps the toast for the rest', () => {
    expect(screen).toContain('rowUndo={rowUndos.get(item.id)}');
    expect(screen).toContain('!rowUndoOn && pendingDeletions.map');
  });
});
