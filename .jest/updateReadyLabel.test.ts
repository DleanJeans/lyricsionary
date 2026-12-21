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
