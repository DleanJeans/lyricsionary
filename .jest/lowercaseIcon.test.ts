import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

describe('lowercase buttons (LYR-469)', () => {
  it('all show the upside-down Shift', () => {
    expect(read('src/components/LowercaseIcon.tsx')).toMatch(/apple-keyboard-shift[\s\S]*180deg/);
    for (const file of ['src/components/WordSenseCard.tsx', 'src/components/WordCard.tsx', 'src/screens/WordLookupScreen.tsx']) {
      expect(read(file)).toContain('<LowercaseIcon');
      expect(read(file)).not.toContain('"text-outline"');
    }
  });

  it('sits after the meaning, which sizes to its text and takes no line breaks', () => {
    const card = read('src/components/WordSenseCard.tsx');
    expect(card).toContain('styles.meaningMeasure');
    expect(card).toContain("text.replace(/\\s*\\n\\s*/g, ' ')");
    expect(card).not.toMatch(/lowercaseButton: \{\s*position: 'absolute'/);
  });
});
