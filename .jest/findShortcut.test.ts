import { findShortcutAction, isFindShortcut } from '../src/utils/findShortcut';

const base = { focused: true, canFind: true, searchOpen: false };
describe('Ctrl+F shortcut', () => {
  it('matches Ctrl+F and Cmd+F only', () => {
    expect(isFindShortcut({ key: 'f', ctrlKey: true })).toBe(true);
    expect(isFindShortcut({ key: 'F', metaKey: true })).toBe(true);
    expect(isFindShortcut({ key: 'f' })).toBe(false);
    expect(isFindShortcut({ key: 'f', ctrlKey: true, shiftKey: true })).toBe(false);
  });
  it('opens, refocuses and closes', () => {
    expect(findShortcutAction({ key: 'f', ctrlKey: true }, base)).toBe('open');
    expect(findShortcutAction({ key: 'f', ctrlKey: true }, { ...base, searchOpen: true })).toBe('focus');
    expect(findShortcutAction({ key: 'Escape' }, { ...base, searchOpen: true })).toBe('close');
    expect(findShortcutAction({ key: 'Escape' }, base)).toBeNull();
  });
  it('leaves the browser default elsewhere', () => {
    const e = { key: 'f', ctrlKey: true };
    expect(findShortcutAction(e, { ...base, focused: false })).toBeNull();
    expect(findShortcutAction(e, { ...base, canFind: false })).toBeNull();
  });
});
