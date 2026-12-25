import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

describe('pulling the skills panel down (LYR-394)', () => {
  const source = readFileSync('src/components/ReviewSkillsStrip.tsx', 'utf8');

  it('has an arrow on the quick answer line that turns up once pulled down', () => {
    expect(source).toMatch(/<QuickNote note=\{quick\}[^>]*>\s*<TouchableOpacity/);
    expect(source).toContain("name={down ? 'chevron-up' : 'chevron-down'}");
  });

  it('never stays down without the line that brings it back', () => {
    expect(source).toContain('const down = pulled && !!quick;');
  });
});
