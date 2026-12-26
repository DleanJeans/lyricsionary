import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { isSaveEnter } from '../src/utils/enterSaves';

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const field = { dataset: { enterSaves: 'true' } };
const root = { contains: () => true };
const press = (more: object = {}) => ({ key: 'Enter', keyCode: 13, target: field, ...more }) as unknown as KeyboardEvent;

describe("Enter in Word Editor's fields on web (LYR-462)", () => {
  it('saves from a marked field inside the editor', () => {
    expect(isSaveEnter(press(), root)).toBe(true);
  });

  it('is left alone elsewhere, such as the note, the address bar and form search', () => {
    expect(isSaveEnter(press({ target: { dataset: {} } }), root)).toBe(false);
    expect(isSaveEnter(press(), { contains: () => false })).toBe(false);
    expect(isSaveEnter(press(), null)).toBe(false);
  });

  it('is not a new line, a held key or an input method confirming a word', () => {
    for (const more of [{ shiftKey: true }, { repeat: true }, { isComposing: true }, { keyCode: 229 }, { key: 'a' }]) {
      expect(isSaveEnter(press(more), root)).toBe(false);
    }
  });

  it('marks the IPA, context and definition fields and presses Save', () => {
    expect(read('src/components/IpaBoxes.tsx')).toContain('{...ENTER_SAVES}');
    expect(read('src/components/WordSenseCard.tsx').split('{...ENTER_SAVES}')).toHaveLength(4);
    const screen = read('src/screens/WordLookupScreen.tsx');
    expect(screen).toContain('if (!isSaveEnter(e, editorRef.current)) return;');
    expect(screen).toContain('if (!nothingToSave && !isSaving) void handleSave();');
  });
});
