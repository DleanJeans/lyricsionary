import { readFileSync } from 'fs';
import { join } from 'path';

const screen = readFileSync(join(__dirname, '..', 'src', 'screens', 'WordLookupScreen.tsx'), 'utf8');

describe('Word Details score pill', () => {
  it('scrolls down to the Skills section when tapped', () => {
    expect(screen).toMatch(/onPress=\{scrollToSkills\}[\s\S]{0,300}<MasteryLevelBadge/);
    expect(screen).toContain('<View ref={skillsRef} collapsable={false}');
    expect(screen).toContain('skillsRef.current.measureLayout(scrollContentRef.current');
  });
});
