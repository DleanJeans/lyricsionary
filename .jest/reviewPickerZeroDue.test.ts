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

describe('Review picker Start review (LYR-199)', () => {
  it('is named Start review and off with no skill ticked', () => {
    expect(src).not.toContain('Start reviewing');
    expect(src).toContain('const canStart = (picked.length > 0 || lettersOn) && skillsPicked.length > 0');
    expect(src).toContain('disabled={!canStart || !!building}');
  });
});
