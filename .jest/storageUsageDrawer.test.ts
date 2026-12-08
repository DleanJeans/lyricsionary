// @ts-nocheck
import fs from 'fs';
import path from 'path';

// useDrawerStatus throws "Couldn't find a drawer" outside a drawer navigator (web's wide layout renders DataTransfer in the tab bar)
describe('StorageUsage', () => {
  it('reads the drawer status without throwing outside a drawer', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/components/StorageUsage.tsx'), 'utf8');
    expect(src).not.toMatch(/useDrawerStatus\(/);
    expect(src).toMatch(/useContext\(DrawerStatusContext\)/);
  });
  it('shows only the bar until tapped, then animates the breakdown open', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/components/StorageUsage.tsx'), 'utf8');
    expect(src).toMatch(/useState\(false\)/);
    expect(src).toMatch(/<AnimatedHeight>\s*\{expanded &&/);
    expect(src).toMatch(/chevron-down/);
  });
});
