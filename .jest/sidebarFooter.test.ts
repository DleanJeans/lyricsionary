import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-679: the bottom of the wide sidebar is short
const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

describe("the wide sidebar's footer", () => {
  const tabBar = read('src/navigation/CustomTabBar.tsx');
  const row = read('src/components/SidebarAccountRow.tsx');

  it('asks for the short buttons and account row', () => {
    expect(tabBar).toMatch(/<VersionInfo compact=\{collapsed\} dense \/>/);
    expect(tabBar).toMatch(/<SidebarAccountRow [^>]*listAbove dense \/>/);
  });

  it('keeps the buttons their usual height, with Reload as narrow as its label when they share a row', () => {
    const buttons = read('src/components/VersionInfo.tsx');
    expect(buttons.match(/\n  dense: \{([^}]*)\}/)![1]).not.toContain('paddingVertical');
    // Not 0: wrapped onto its own row, Reload still fills it
    expect(buttons.match(/\n  denseCheck: \{([^}]*)\}/)![1]).toContain('flexGrow: 1000');
    expect(buttons).toContain('dense && styles.denseCheck, styles.primaryButton');
  });

  it('has the sync status under the name, not on a line of its own', () => {
    expect(row).toMatch(/styles\.statusInline\}>\{statusLine\}/);
    expect(row).toMatch(/\{!dense && \(\s+<Pressable style=\{styles\.statusRow\}/);
  });

  it('leaves no margin under the divider on top of the gap', () => {
    expect(tabBar.match(/\n  divider: \{([^}]*)\}/)![1]).not.toContain('margin' + 'Bottom');
  });
});
