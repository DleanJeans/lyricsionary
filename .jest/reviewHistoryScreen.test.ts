// @ts-nocheck
import { readFileSync } from 'fs';
import { join } from 'path';

const screen = readFileSync(join(__dirname, '../src/screens/ReviewHistoryScreen.tsx'), 'utf8');

describe('Review history screen (LYR-67)', () => {
  it('opens a tapped word in the right panel on wide web, like Words', () => {
    // While the screen is focused (a focus effect, LYR-176)
    expect(screen).toMatch(/useFocusEffect\(useCallback\(\(\) => hostLookupWhile\('ReviewHistory', isWide\)/);
    expect(screen).toMatch(/openWordDetails\(params\)/);
    expect(screen).toMatch(/<WordLookupScreen embedded \/>/);
  });

  it("keeps the language filter at its chips' full height", () => {
    expect(screen).toMatch(/chipScroll: \{[^}]*flexShrink: 0/);
  });

  it('shows a spinner while the reviews are worked out', () => {
    expect(screen).toMatch(/!reviews \? \(\s*<ActivityIndicator/);
  });

  it('keeps the rebuilt note in an info button beside the duration', () => {
    expect(screen).toMatch(/review\.rebuilt && <InfoTip text=\{REBUILT_NOTE\} \/>/);
  });

  it('docks "Review the wrong words again" under the scrolling list', () => {
    const detail = screen.slice(screen.indexOf('function ReviewDetail'));
    expect(detail.indexOf('</ScrollView>')).toBeLessThan(detail.indexOf('styles.dock'));
    expect(detail.indexOf('styles.dock')).toBeLessThan(detail.indexOf('Review the ${wrongWords.length}'));
  });

  it("draws the info bubble over the card's chips", () => {
    expect(screen).toMatch(/cardTop: \{[^}]*zIndex: 2/);
  });
});
