import * as fs from 'fs';
import * as path from 'path';

// Screens that don't use ScreenWrapper must pad for the (resizable) sidebar themselves
describe('Word Detail beside the sidebar', () => {
  it('pads its left by the live sidebar width on wide screens', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
    expect(src).toContain('useSidebarWidth');
    expect(src).toMatch(/isWide && \{ paddingLeft: sidebarWidth \}/);
  });
});
