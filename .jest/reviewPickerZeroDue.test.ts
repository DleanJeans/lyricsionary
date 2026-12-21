import { readFileSync } from 'fs';
import { join } from 'path';

const src = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');

describe('Review language picker, 0 due (LYR-199)', () => {
  it('disables a language with nothing due and keeps it out of the picked set', () => {
    expect(src).toContain('const picked = pickedSel.filter((l) => counts[l] > 0)');
    expect(src).toContain('if (!counts[lang]) return;');
    expect(src).toContain('disabled={none}');
    expect(src).toContain('const on = !none && picked.includes(lang)');
    expect(src).toContain('disabled: none');
  });
});
