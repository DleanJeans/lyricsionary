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
