import { readFileSync } from 'fs';
import { join } from 'path';

describe('embedded Look Up header', () => {
  it('keeps the word (e.g. a phrase) on one line beside the level pill', () => {
    const src = readFileSync(join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
    expect(src).toMatch(/styles\.headerTitleInRow\]\} numberOfLines=\{1\}/);
  });
});

describe('embedded Look Up header title sizing', () => {
  it('does not use flex: 0 (web flex-basis 0 hides a one-line word)', () => {
    const src = readFileSync(join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
    const block = src.slice(src.indexOf('headerTitleInRow: {'), src.indexOf('headerIcon: {'));
    expect(block).not.toMatch(/flex: 0,/);
    expect(block).toMatch(/flexBasis: 'auto'/);
  });
});
