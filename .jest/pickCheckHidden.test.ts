import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

// LYR-406: a pick quiz shows Check only once an option is selected
describe('pick quiz Check button', () => {
  const src = readFileSync(join(__dirname, '../src/components/WordQuiz.tsx'), 'utf8');
  const button = src.slice(src.indexOf('export function PickCheckButton'), src.indexOf('const afterPaint'));

  it('is hidden and can\'t be pressed with nothing selected', () => {
    expect(button).toContain('const off = pick.selected === null;');
    expect(button).toContain('off && styles.pickCheckHidden]}');
    expect(button).toContain('disabled={off || pick.checking}');
    expect(src).toMatch(/pickCheckHidden: \{\s*opacity: 0,\s*\}/);
  });

  // Hidden rather than left out, so the options and the bar above don't move when it shows
  it('keeps its place', () => {
    expect(button).not.toMatch(/if \(off\) return/);
    expect(button).not.toMatch(/display: 'none'/);
  });
});
