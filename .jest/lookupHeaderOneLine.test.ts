import { readFileSync } from 'fs';
import { join } from 'path';

describe('embedded Look Up header', () => {
  it('keeps the word (e.g. a phrase) on one line beside the level pill, rolling when too long (LYR-178)', () => {
    const src = readFileSync(join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
    expect(src).toMatch(/<RollingText[^>]*>\s*<Text style=\{\[styles\.headerTitle, styles\.headerTitleInRow\]\}>/);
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

describe('Word Details header centring (LYR-336)', () => {
  it('gives the close button and the actions equal sides around the word', () => {
    const screen = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'screens', 'WordLookupScreen.tsx'), 'utf8');
    expect(screen).toMatch(/headerSide: \{[^}]*flexGrow: 1,\s*flexBasis: 0,/);
    expect(screen).toContain('<View style={[styles.headerSide, styles.headerActions]}>');
  });
});
