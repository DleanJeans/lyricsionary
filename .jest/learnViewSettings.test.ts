import { readFileSync } from 'fs';
import { join } from 'path';

const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('Text size and 1 by 1 in Lyrics Display Settings (LYR-378)', () => {
  const panel = src('components/LearnSettingsPanel.tsx');
  const bar = src('components/LearnActionBar.tsx');

  it('the settings have the text size buttons and 1 by 1', () => {
    expect(panel).toContain('label="Decrease text size"');
    expect(panel).toContain('label="Increase text size"');
    expect(panel).toContain('label="1 by 1"');
  });

  it('the toolbar has neither', () => {
    expect(bar).not.toContain('text size');
    expect(bar).not.toContain('1 by 1');
  });

  it('turning 1 by 1 on closes the settings, so its line shows', () => {
    expect(src('screens/LearnScreen.tsx')).toMatch(/if \(lineByLine === null\) closeSettings\(\);\s+toggleLineByLine\(\);/);
  });

  it('the word count is not cut off', () => {
    expect(src('screens/LearnScreen.tsx')).not.toMatch(/styles\.headerWords\} numberOfLines/);
  });
});
