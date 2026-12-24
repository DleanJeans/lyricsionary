import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-311: Words' select mode only counts, selects all and unsaves; the "Set to" level buttons are gone
const read = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('Words select mode bar', () => {
  it('has no "Set to" level buttons', () => {
    expect(read('components/BulkEditBar.tsx')).not.toMatch(/Set to|onSetLevel|MASTERY_LEVELS/);
    expect(read('screens/WordsScreen.tsx')).not.toContain('onSetLevel');
  });
});
