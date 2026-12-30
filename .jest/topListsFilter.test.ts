import { readFileSync } from 'node:fs';

const screen = readFileSync('src/screens/WordsScreen.tsx', 'utf8');

describe('Top lists without Not saved only (LYR-643)', () => {
  it('has no checkbox: Not saved is one of the levels in the filter', () => {
    expect(screen).not.toContain('Not saved only');
    expect(screen).not.toContain('hideSavedInTop');
    expect(screen).toContain("label={level === 'Unsaved' ? 'Not saved' : level}");
  });

  it('filters Common by the same levels, from its own menu on a phone', () => {
    expect(screen).toContain('!hiddenTopLevels.includes(topLevelOf(w))');
    expect(screen).toContain('levelItems(commonLevelCounts)');
    expect(screen).toContain("topMode === 'seen' ? topSortMenu : commonFilterMenu");
  });

  it('keeps the level column only for the languages picked', () => {
    expect(screen).toContain('hasLevelColumn(selectedLanguages.length ? selectedLanguages.map((language) => ({ language })) : seenFrequencies)');
  });
});
