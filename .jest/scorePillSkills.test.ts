import { readFileSync } from 'fs';
import { join } from 'path';

const screen = readFileSync(join(__dirname, '..', 'src', 'screens', 'WordLookupScreen.tsx'), 'utf8');

describe('Word Details score pill', () => {
  it('opens the Skills tab when tapped (LYR-298, LYR-332)', () => {
    expect(screen).toMatch(/onPress=\{showSkills\}[\s\S]{0,300}<MasteryLevelBadge/);
    expect(screen).toMatch(/const showSkills = \(\) => \{\s*setSheetUp\(false\);\s*setTab\('skills'\);/);
  });

  it('is beside the word in the panel, and on the line under it on the phone', () => {
    expect(screen).toContain('badge={embedded ? undefined : scorePill}');
    expect(screen).toMatch(/<View style=\{styles\.headerTitleRow\}>\s*\{scorePill\}/);
  });
});
