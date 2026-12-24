import { readFileSync } from 'fs';

const src = (file: string) => readFileSync(`src/components/${file}`, 'utf8');

describe('New word card while its meaning loads', () => {
  const card = src('NewWordCard.tsx');

  it('opens the same skill bars as the saved word card, not the old % buttons', () => {
    expect(card).toContain('<WordSkillBars entry={saved ?? unsaved} bare={inSheet}');
    expect(card).not.toMatch(/MasteryLevelSelector|setWordLevelButton/);
    expect(src('MasteryLevelSelector.tsx')).not.toContain("label: '25%'");
  });

  it('keeps the bars open when the saved word card takes its place', () => {
    expect(card).toContain('onLevelOpenChange?.(!choosingLevel)');
    expect(src('TappedWordCard.tsx')).toContain('levelOpen={skillsOpenFor.current === word}');
    expect(src('WordCard.tsx')).toContain('useState(levelOpen)');
  });
});
