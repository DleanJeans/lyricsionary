import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const src = (p: string) => readFileSync(`src/${p}`, 'utf8');

describe('a Total bar where the score ring was, percentages beside the names (LYR-558)', () => {
  const skills = src('components/WordSkills.tsx');

  it('has no score ring, on a word or on picked words', () => {
    expect(skills).not.toContain('ScoreRing');
    expect(skills.match(/<TotalRow /g)).toHaveLength(2);
  });

  it('writes each percentage beside its name', () => {
    expect(skills).toContain('`${SKILL_NAMES[skill]} ${value}%`');
    expect(skills).toContain('`${text} ${points}%`');
    expect(skills).toContain('`Total ${score}%`');
    expect(skills).not.toContain('styles.skillValue');
  });

  it('calls the result\'s score Total too', () => {
    expect(src('components/WordQuiz.tsx')).toContain('`Total ${scoreAfter}%`');
  });

  it('still sets every skill from Total', () => {
    expect(skills).toContain('Tap to set all skills');
    expect(skills).toContain("setEditing((e) => (e === 'all' ? null : 'all'))");
  });
});
