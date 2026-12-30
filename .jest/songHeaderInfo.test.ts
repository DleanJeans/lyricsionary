import { readFileSync } from 'fs';
import { join } from 'path';

const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('Song header without the Next button (LYR-640)', () => {
  const screen = src('screens/LearnScreen.tsx');

  it('has no Next button', () => {
    expect(src('components/LearnActionBar.tsx')).not.toContain('flag-outline');
  });

  it('shows the flags and word count under the names, not in a bar of their own', () => {
    expect(screen).toMatch(/\{!menuInButtons && musicMenu\}\s*<\/View>\s*\)\}\s*\{headerInfo\}/);
    expect(screen).toMatch(/const actionBar = headerShowsInfo \? null :/);
  });

  it('keeps the line by line arrows on the word count row', () => {
    expect(screen).toContain('<LineStepper lineStep={lineStepper} onEditLine={editLine} />');
  });
});
