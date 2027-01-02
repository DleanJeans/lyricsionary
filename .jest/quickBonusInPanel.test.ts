import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(join(__dirname, '../src/components', name), 'utf8');

// LYR-406: the Quick Bonus text and bar are inside the skill panel from the start, and the result takes their place
describe('Quick Bonus inside the skill panel', () => {
  const strip = read('ReviewSkillsStrip.tsx');
  const session = read('ReviewSession.tsx');

  it('is drawn by the panel, not above it', () => {
    expect(session).not.toContain('<QuickBonusBar');
    expect(session).toContain('countdown={pickCheck?.bonus}');
  });

  it('is where the result line shows up', () => {
    expect(strip).toMatch(/\{quick \? \([\s\S]{0,700}<\/QuickNote>\s*\) : counting \? \(\s*<QuickBonusBar \{\.\.\.counting\}/);
  });

  it('stays past Check until that line is there, and greys when nothing was won', () => {
    expect(strip).toContain('const counting = countdown ?? (answered ? held : undefined);');
    expect(strip).toContain('lost={answered && judged && !note}');
    expect(session).toContain('judged={!!flightShown?.mid}');
  });

  it('leaves no shift when the line takes over', () => {
    expect(strip).toContain('style={held && !down ? styles.afterCountdown : undefined}');
    expect(strip).toContain('afterCountdown: { minHeight: 37 + StyleSheet.hairlineWidth');
    // Nor does an empty meanings list add a row gap at Check, for a word with one meaning
    expect(strip).toContain("skills.includes('meaning') && shownMeanings(entry, asked) ? (");
  });
});
