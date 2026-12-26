import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reviewSkillRows } from '../src/utils/reviewSkillRows';
import { afterTypeAnswer, setSpeakingOff, type SkillWord } from '../src/utils/skills';

// LYR-206: a locked skill in the review strip says "Unlocked at [Meaning icon] n%" in place of its empty bars
const start = new Date(2026, 11, 21, 10).getTime();
const word: SkillWord = { language: 'German', pronunciation: 'eːɐ̯', contexts: [{ context: 'Da er nämlich genau wusste' }], audio: [{}] };

describe('reviewSkillRows unlockAt', () => {
  beforeEach(() => setSpeakingOff([]));

  it('gives the Meaning % that unlocks each locked skill', () => {
    const rows = reviewSkillRows(word);
    expect(rows.map((r) => r.unlockAt)).toEqual([null, 25, 50, 50]);
  });

  it('drops it once Meaning reaches the mark', () => {
    const w = { ...word, ...afterTypeAnswer(word, 'meaning', true, false, start) };
    const rows = reviewSkillRows(w, 'meaning');
    expect(rows.find((r) => r.skill === 'listening')?.unlockAt).toBeNull();
    expect(rows.find((r) => r.skill === 'writing')?.unlockAt).toBe(50);
  });

  it('is null for a skill that is off or has no audio', () => {
    setSpeakingOff(['German']);
    const rows = reviewSkillRows({ ...word, audio: [] });
    expect(rows.find((r) => r.skill === 'speaking')?.unlockAt).toBeNull();
    expect(rows.find((r) => r.skill === 'listening')?.unlockAt).toBeNull();
  });
});

describe('review skills strip locked line', () => {
  const src = readFileSync(join(__dirname, '../src/components/ReviewSkillsStrip.tsx'), 'utf8');

  it('says "Unlocked at" with the Meaning icon and the %', () => {
    expect(src).toContain('<Text style={styles.unlockText}>Unlocked at</Text>');
    expect(src).toContain('name={SKILL_ICONS.meaning as any}');
    expect(src).toContain('{`${at}%`}');
  });

  it('shows it in place of the bar and the points, under the name when names show', () => {
    expect(src).toContain('<UnlockLine at={r.unlockAt} />');
    expect(src).toContain('<UnlockLine at={r.unlockAt} below />');
    expect(src).toContain('{r.unlockAt === null && <SkillValue row={r} named={named} full={full} />}');
    // No lock icon in the points column any more
    expect(src).not.toContain('lock-closed');
  });

  it('narrows the points column while names are hidden so the bars reach further right', () => {
    expect(src).toContain('valueTight: { minWidth: 22 }');
    expect(src).toContain('!named && styles.valueTight');
  });
});
