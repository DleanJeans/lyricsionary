import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-236: the Delete button under the skill bars must keep a gap from the last skill row
describe('WordCard Delete button gap', () => {
  const src = readFileSync(join(__dirname, '../src/components/WordCard.tsx'), 'utf8');
  it('wraps the Delete button in a spaced container below the skill bars', () => {
    expect(src).toMatch(/<View style=\{styles\.deleteGap\}><DeleteWordButton/);
    expect(src).toMatch(/deleteGap:\s*\{\s*marginTop:\s*16/);
  });
});
