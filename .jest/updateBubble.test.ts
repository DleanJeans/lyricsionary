import { readFileSync } from 'fs';
import { join } from 'path';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

// LYR-451: Check updates and Restart answer in a speech bubble from their button, not a system dialog
describe('VersionInfo speech bubble', () => {
  const src = read('src/components/VersionInfo.tsx');

  it('opens no browser or system dialog', () => {
    expect(src).not.toContain('window.alert');
    expect(src).not.toContain('Alert.alert');
  });

  it('points the bubble at the button it is about', () => {
    expect(src).toContain("kind === 'restartFailed' ? restartRef : checkRef");
    expect(src).toContain('ref={checkRef}');
    expect(src.match(/ref=\{restartRef\}/g)).toHaveLength(2);
    expect(src).toMatch(/<Popover [^\n]* over>/);
  });

  it('closes "No updates" by itself', () => {
    expect(src).toContain("bubble?.kind !== 'noUpdates'");
  });

  it('sits over the button with the arrow under the card', () => {
    const popover = read('src/components/Popover.tsx');
    expect(popover).toContain('anchor.y + statusBarOffset - POPOVER_GAP - cardHeight');
    expect(popover).toContain('(!!above || over) && styles.arrowBelow');
  });
});
