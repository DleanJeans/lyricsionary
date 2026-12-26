import { describe, expect, it } from 'vitest';
import { shortcutHint, shortcutOf } from '../src/utils/webShortcuts';

const alt = (key: string, code: string, more: object = {}) => shortcutOf({ key, code, altKey: true, ...more });

describe('web keyboard shortcuts (LYR-474)', () => {
  it('takes the printed Latin letter, so AZERTY W is W', () => {
    expect(alt('w', 'KeyZ')).toBe('W');
  });
  it('falls back to the physical key where Option or another alphabet types something else', () => {
    expect(alt('∑', 'KeyW')).toBe('W');
    expect(alt('ц', 'KeyW')).toBe('W');
    expect(alt('Dead', 'KeyE')).toBe('E');
    expect(alt('≤', 'Comma')).toBe(',');
    expect(alt('«', 'Backslash')).toBe('\\');
  });
  it('reads numbers from the physical key, and Shift for the Word Editor', () => {
    expect(alt('&', 'Digit1')).toBe('1');
    expect(alt('!', 'Digit1', { shiftKey: true })).toBe('⇧1');
    expect(alt('C', 'KeyC', { shiftKey: true })).toBe('⇧C');
  });
  it('ignores keys without Alt, AltGr (Ctrl+Alt), Command, and keys with no shortcut', () => {
    expect(shortcutOf({ key: 'w', code: 'KeyW' })).toBeNull();
    expect(alt('@', 'KeyQ', { ctrlKey: true })).toBeNull();
    expect(alt('w', 'KeyW', { metaKey: true })).toBeNull();
    expect(alt('ArrowLeft', 'ArrowLeft')).toBeNull();
  });
  it('labels search with the find shortcut of the system', () => {
    expect(shortcutHint('Find', true)).toBe('⌘F');
    expect(shortcutHint('Find', false)).toBe('Ctrl F');
    expect(shortcutHint('⇧S', false)).toBe('⇧S');
  });
});
