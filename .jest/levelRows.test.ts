declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');
const src = (path: string): string => readFileSync(join(__dirname, '../src', path), 'utf8');

describe('Level rows (LYR-680)', () => {
  const level = src('components/CefrLevel.tsx');
  const reach = src('components/ReachLevel.tsx');
  const session = src('components/ReviewSession.tsx');

  it('draws the same row in the Progress tab and Review setup', () => {
    for (const code of [level, session]) {
      expect(code).toContain('<LevelRowHead');
      expect(code).toContain('<LevelRowTexts');
    }
  });

  it('shows a language\'s details in Review setup on a phone only once it is ticked', () => {
    expect(session).toContain('const detailed = columns || on;');
    expect(session).toMatch(/<Collapse open=\{detailed\}>\s*<LevelRowTexts/);
  });

  it('has no Get closer button, and a button only for a step that can be reached', () => {
    expect(reach).not.toMatch(/Get closer|closerLabel/);
    expect(reach).toContain("if (!next || nextLevelKind(next) !== 'reach')");
    expect(session).toContain(".filter((n) => nextLevelKind(n) === 'reach'), picked)");
  });

  it('colors the next step as the next level', () => {
    expect(reach).toContain('const rank = progress.next ?? progress.level;');
  });

  it('fills the level reached', () => {
    expect(level).toContain('[styles.rowLevel, { backgroundColor: cefrFill(progress.level) }]');
  });

  it('puts the flame in the icon column and the streak days after the bar', () => {
    const goal = src('components/ReviewGoal.tsx');
    expect(goal.indexOf('styles.flame')).toBeLessThan(goal.indexOf('styles.track'));
    expect(goal.indexOf('styles.track')).toBeLessThan(goal.indexOf('styles.days, goal.met'));
  });
});
