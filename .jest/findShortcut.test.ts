import { findShortcutAction, isFindShortcut } from '../src/utils/findShortcut';

const base = { web: true, focused: true, inQuiz: false, hasLyrics: true, searchOpen: false };
describe('Learn Ctrl+F shortcut', () => {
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
    expect(findShortcutAction(e, { ...base, web: false })).toBeNull();
    expect(findShortcutAction(e, { ...base, focused: false })).toBeNull();
    expect(findShortcutAction(e, { ...base, inQuiz: true })).toBeNull();
    expect(findShortcutAction(e, { ...base, hasLyrics: false })).toBeNull();
  });
});
