import { readFileSync } from 'fs';
import { join } from 'path';

const screen = readFileSync(join(__dirname, '..', 'src', 'screens', 'WordLookupScreen.tsx'), 'utf8');

describe('Word Details score pill', () => {
  it('opens the Skills tab when tapped (LYR-298, LYR-332)', () => {
    expect(screen).toMatch(/onPress=\{showSkills\}[\s\S]{0,300}<MasteryLevelBadge/);
    expect(screen).toMatch(/const showSkills = \(\) => \{\s*setSheetUp\(false\);\s*setTab\('skills'\);/);
  });

  it('is on the line under the word, in the web panel as on the phone (LYR-336)', () => {
    expect(screen).toContain('badge={scorePill}');
    expect(screen).not.toMatch(/styles\.headerTitleRow\}>\s*\{scorePill\}/);
  });
});
