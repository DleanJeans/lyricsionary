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
    expect(fold).toContain('useSharedValue(collapsed ? 0 : 1)');
    expect(fold).toContain('height: startsAway ? 0 : height ?? undefined');
  });

  it('slides on the UI thread, so a busy word opening cannot flash it whole (LYR-564)', () => {
    const fold = read('src/components/FoldAway.tsx');
    expect(fold).toContain('useAnimatedStyle(');
    expect(fold).not.toContain('Animated.timing');
  });

  it('lifts the Wiktionary | Google bar in the same frame, which hangs from the bottom while down (LYR-564)', () => {
    const sheet = read('src/components/PullUpSheet.tsx');
    expect(sheet).toContain('resting ? styles.fromBottom : styles.fromTop');
    expect(sheet).toContain('if (!restingRef.current || !travelRef.current) setHeight(');
  });
});
