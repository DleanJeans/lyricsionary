import { readFileSync } from 'fs';
import { join } from 'path';

describe('embedded Look Up header', () => {
  it('keeps the word (e.g. a phrase) on one line beside the level pill', () => {
    const src = readFileSync(join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
    expect(src).toMatch(/styles\.headerTitleInRow\]\} numberOfLines=\{1\}/);
  });
});
