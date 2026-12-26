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

// LYR-253: both buttons share one style and size, and wrap instead of shrinking or cutting their labels
describe('VersionInfo button sizing', () => {
  const src = readFileSync(join(__dirname, '../src/components/VersionInfo.tsx'), 'utf8');
  it('gives both buttons the same size and never clips a label', () => {
    expect(src.match(/style=\{\[styles\.button, /g)).toHaveLength(3);
    expect(src).toMatch(/button: \{\s*flexGrow: 1,\s*flexBasis: 116,/);
    expect(src).not.toContain('numberOfLines');
  });
});

// LYR-447: the download cloud only shows once an update is ready
describe('update icons', () => {
  const read = (p: string) => readFileSync(join(__dirname, '../src/components', p), 'utf8');
  it('keeps the cloud for the update-ready button', () => {
    const src = read('VersionInfo.tsx');
    const split = src.indexOf('  return (\n    <View', src.indexOf('if (updateReady)'));
    expect(split).toBeGreaterThan(0);
    const [ready, idle] = [src.slice(0, split), src.slice(split)];
    expect(ready).toContain('name="cloud-download-outline"');
    expect(idle).not.toContain('cloud-download');
    expect(idle).toContain('name="sync-outline"');
    expect(idle).toContain('name="power-outline"');
  });
  it('is not on the crash screen, where no update is known yet', () => {
    expect(read('CrashGuard.tsx')).not.toContain('cloud-download');
  });
});
