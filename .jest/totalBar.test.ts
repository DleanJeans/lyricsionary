import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const src = (p: string) => readFileSync(`src/${p}`, 'utf8');

describe('a Total bar where the score ring was, percentages beside the names (LYR-558)', () => {
  const skills = src('components/WordSkills.tsx');

  it('has no score ring, on a word or on picked words', () => {
    expect(skills).not.toContain('ScoreRing');
    expect(skills.match(/<TotalRow /g)).toHaveLength(2);
  });

  it('writes each percentage right-aligned in a column after the names (LYR-582)', () => {
    expect(skills).toContain('<Name name={SKILL_NAMES[skill]} value={off ? null : value} from={before?.points}');
    expect(skills).toContain('<Name name={text} value={points} from={from} style={styles.senseName} />');
    expect(skills).toContain('<Name name="Total" value={score} from={from} style={styles.totalName} />');
    expect(skills).toMatch(/skillValue: \{[^}]*textAlign: 'right'/);
  });

  it('calls the result\'s score Total too', () => {
    expect(src('components/WordQuiz.tsx')).toContain('`Total ${scoreAfter}%`');
  });

  it('still sets every skill from Total', () => {
    expect(skills).toContain('label="all skills"');
    expect(skills).toContain("set('all', () => onSetAll(v))");
  });
});
