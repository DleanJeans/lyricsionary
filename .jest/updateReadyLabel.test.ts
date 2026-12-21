import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-197: the update button reads "Update available. Reload to update." (no comma)
describe('VersionInfo update label', () => {
  const src = readFileSync(join(__dirname, '../src/components/VersionInfo.tsx'), 'utf8');
  it('uses the new wording', () => {
    expect(src).toContain("'Update available. Reload to update.'");
    expect(src).not.toContain('Update ready, reload');
  });
});

// LYR-197: the Reload button is sized to its content so Check for updates can use a bigger font
describe('VersionInfo button sizing', () => {
  const src = readFileSync(join(__dirname, '../src/components/VersionInfo.tsx'), 'utf8');
  it('does not stretch the restart button and gives the check label a larger max font (also the update-ready button)', () => {
    expect(src).toMatch(/restartButton: \{\s*flexShrink: 0,/);
    expect(src).toContain("key === 'restart' ? 13 : 16");
  });
});
