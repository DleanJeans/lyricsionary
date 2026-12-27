import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLASS_SOURCE_HEIGHT, SOLID_SOURCE_PADDING, sourceBarSpace } from '../src/utils/glassHeader';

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
    expect(header).not.toMatch(/blur/i);
  });

  it('ends the Word Editor’s bar above Android’s own buttons', () => {
    expect(sourceBarSpace(true, 24)).toBe(GLASS_SOURCE_HEIGHT + 2 * SOLID_SOURCE_PADDING + 24);
    expect(sourceBarSpace(true, 0)).toBe(GLASS_SOURCE_HEIGHT + 2 * SOLID_SOURCE_PADDING);
    expect(sourceBarSpace(false, 34)).toBe(GLASS_SOURCE_HEIGHT + 28);
  });

  it('ends the open page above the solid bar, and runs it behind the glass', () => {
    const editor = source('screens/WordLookupScreen.tsx');
    expect(editor).toContain('barRoom={sourceGlass && solidBar ? barSpace : 0}');
    expect(editor).toContain('sourceGlass && !solidBar && { contentInset');
  });
});
