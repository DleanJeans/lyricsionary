// LYR-183: one look per kind of element, from the shared styles in src/constants/theme.ts
vi.mock('react-native', () => ({ StyleSheet: { create: <T,>(s: T) => s } }));

import { Colors, Opacity, Radius, Tint, ui } from '../src/constants/theme';

const fs: any = require('fs');
const root: string = (globalThis as any).process.cwd();
const read = (f: string) => fs.readFileSync(`${root}/${f}`, 'utf8');

describe('shared element styles', () => {
  it('pills are choices, rounded rectangles are actions', () => {
    expect(ui.chip).toMatchObject({ height: 32, borderRadius: Radius.chip, borderColor: Colors.border, backgroundColor: Colors.surface });
    expect(Radius.chip).toBe(16);
    expect(ui.button.borderRadius).toBe(12);
    expect(ui.outlineButton).toMatchObject({ borderRadius: 12, borderColor: Colors.primary });
    expect(ui.tile.borderRadius).toBe(12);
  });

  it('selected is solid primary with white text', () => {
    expect(ui.chipOn).toEqual({ backgroundColor: Colors.primary, borderColor: Colors.primary });
    expect(ui.buttonOn).toEqual({ backgroundColor: Colors.primary, borderColor: Colors.primary });
    expect(ui.chipTextOn).toEqual({ color: Colors.white });
  });

  it('dashed means add, tiles share one tint, one fade for pressed and disabled', () => {
    expect(ui.addChip).toMatchObject({ borderStyle: 'dashed', borderColor: Colors.primary, height: 32 });
    expect(ui.tileOn.backgroundColor).toBe(Tint.selected);
    expect(Opacity).toEqual({ pressed: 0.72, disabled: 0.4 });
  });
});

describe('screens use the shared styles', () => {
  it.each([
    'src/components/ReviewSession.tsx',
    'src/components/WriteMode.tsx',
    'src/components/BrowserExtension.tsx',
    'src/screens/WordsScreen.tsx',
  ])('%s picks one option with TabSwitch', (f) => {
    const src = read(f);
    expect(src).toContain('<TabSwitch');
    expect(src).not.toMatch(/savedSegment|modeSegment|accessibilityRole="radiogroup"/);
  });

  it("keeps Write's underlined Write | Translate | Saved tabs (LYR-190)", () => {
    expect(read('src/components/WriteMode.tsx')).toMatch(/<TabSwitch\s+underline/);
  });

  it.each([
    'src/components/LanguageTabButtons.tsx',
    'src/screens/SongsScreen.tsx',
    'src/components/Chip.tsx',
    'src/components/AnkiExport.tsx',
    'src/components/LearnActionBar.tsx',
    'src/components/SidebarStreaks.tsx',
    'src/screens/EditorScreen.tsx',
  ])('%s uses the filter chip', (f) => {
    expect(read(f)).toMatch(/ui\.chip\b/);
  });

  it('Editor: translation tabs and versions are chips, adding is dashed', () => {
    const src = read('src/screens/EditorScreen.tsx');
    expect(src).toMatch(/tab: \{\n\s*\.\.\.ui\.chip,/);
    expect(src).toContain('addTab: ui.addChip,');
    expect(src).toContain('toggle: ui.outlineButton,');
    const versions = read('src/components/OriginalVersions.tsx');
    expect(versions).toContain('ui.chip,');
    expect(versions).toContain('ui.addChip');
  });

  it("a calendar day always has a border width, as Android crashes on a gradient in a border that went away (LYR-577)", () => {
    const src = read('src/components/SidebarStreaks.tsx');
    expect(src).toMatch(/styles\.dot, d\.met && FLAME_GRADIENT/);
    expect(src).toMatch(/\n  dot: \{[^}]*borderWidth: 0,/);
  });
});
