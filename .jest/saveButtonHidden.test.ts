import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

describe("Word Details' Save button with nothing to save (LYR-453)", () => {
  const screen = read('src/screens/WordLookupScreen.tsx');

  it('is slid away instead of greyed out', () => {
    expect(screen).toContain('const saveHidden = nothingToSave && !isSaving;');
    expect(screen).toContain('<FoldAway collapsed={saveHidden}>');
    expect(screen).not.toContain('saveButtonDisabled');
  });

  it('starts away, without showing for a moment first', () => {
    const fold = read('src/components/FoldAway.tsx');
    expect(fold).toContain('new Animated.Value(collapsed ? 0 : 1)');
    expect(fold).toContain('height === null ? (collapsed ? 0 : undefined)');
  });
});
