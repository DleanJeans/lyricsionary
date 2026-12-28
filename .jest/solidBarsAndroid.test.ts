import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLASS_SOURCE_HEIGHT, NARROW_PHONE, SOLID_SOURCE_PADDING, sourceBarSpace } from '../src/utils/glassHeader';

const source = (file: string) => readFileSync(`src/${file}`, 'utf8');

describe('Solid bars on Android, in place of Liquid Glass (LYR-566)', () => {
  it('has them on Android only, without the glass module', () => {
    const bar = source('navigation/floatingTabBar.tsx');
    expect(bar).toContain("Glass ? 'glass' : Platform.OS === 'android' ? 'solid' : null");
    for (const file of ['hooks/useGlassHeader.ts', 'hooks/useHidingRows.ts', 'components/GlassHeader.tsx', 'screens/WordLookupScreen.tsx']) {
      expect(source(file)).toContain('OVER_TEXT_BARS');
    }
  });

  it('fills the pills and the whole bar, with nothing blurred', () => {
    const header = source('components/GlassHeader.tsx');
    expect(header).toContain("OVER_TEXT_BARS === 'solid' ? (");
    expect(header).toContain('styles.solidPill');
    // Rounded to whole pixels, a bar that starts at the edge can leave a row of text over it
    expect(header).toContain('top: -top - SOLID_BAR_OVER');
    expect(header).not.toMatch(/blur/i);
  });

  it('ends the Word Editor’s bar above Android’s own buttons', () => {
    expect(sourceBarSpace(true, 24)).toBe(GLASS_SOURCE_HEIGHT + 2 * SOLID_SOURCE_PADDING + 24);
    expect(sourceBarSpace(true, 0)).toBe(GLASS_SOURCE_HEIGHT + 2 * SOLID_SOURCE_PADDING);
    expect(sourceBarSpace(false, 34)).toBe(GLASS_SOURCE_HEIGHT + 28);
  });

  it('ends the open page above the solid bar, and runs it behind the glass', () => {
    const editor = source('screens/WordLookupScreen.tsx');
    expect(editor).toContain('barRoom={sourceGlass && solidBar && !barHidden ? barSpace : 0}');
    expect(editor).toContain('sourceGlass && !solidBar && { contentInset');
  });

  // 360 wide: the search button beside Saved | Top | Unsaved was squeezed, and Wiktionary cut off beside Save
  it('tightens the named pills on a narrow phone', () => {
    expect(NARROW_PHONE).toBeGreaterThan(360);
    expect(NARROW_PHONE).toBeLessThan(375);
    expect(source('components/TabSwitch.tsx')).toContain('useWindowDimensions().width < NARROW_PHONE && (compact || tall)');
    expect(source('components/GlassSourceBar.tsx')).toContain('< NARROW_PHONE ? SAVE_WIDTH_NARROW : SAVE_WIDTH');
  });
});
