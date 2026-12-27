import { readFileSync } from 'fs';
import { Colors } from '../src/constants/theme';
import { scoreColor, SCORE_GRADIENT } from '../src/utils/scoreColor';

vi.mock('react-native', () => ({ StyleSheet: { create: (s: object) => s } }));

// LYR-582: each skill bar is one solid color, off the Total bar's gradient at its value
describe('a skill bar\'s color', () => {
  it('is the gradient\'s own color at each stop', () => {
    expect(scoreColor(0)).toBe(Colors.masterySeen);
    expect(scoreColor(25)).toBe(Colors.masteryRecognized);
    expect(scoreColor(50)).toBe(Colors.masteryRecalled);
    expect(scoreColor(100)).toBe(Colors.masteryKnown);
    expect(SCORE_GRADIENT).toContain(`${Colors.masteryRecalled} 50%`);
  });

  it('blends between stops and stays in range', () => {
    expect(scoreColor(75)).toBe('#52CF65');
    expect(scoreColor(-5)).toBe(Colors.masterySeen);
    expect(scoreColor(120)).toBe(Colors.masteryKnown);
  });

  it('colors the skill and meaning bars', () => {
    const skills = readFileSync('src/components/WordSkills.tsx', 'utf8');
    expect(skills.match(/backgroundColor: color/g)).toHaveLength(4);
    expect(skills).toContain('scoreColor(value)');
    expect(skills).toContain('scoreColor(points)');
  });
});
