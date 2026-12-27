import { readFileSync } from 'fs';

// LYR-492: on Words' Saved list the level bar and card scroll away and only the filter row stays docked,
// cards drop the flag while one language is picked, and their CEFR level sits at the end of the second line
const read = (file: string) => readFileSync(`src/${file}`, 'utf8');

describe('Words Saved list header', () => {
  const screen = read('screens/WordsScreen.tsx');

  it('scrolls the level bar away and docks the filter row', () => {
    expect(screen).toContain('ListHeaderComponent={<SavedHeader dock={dock} />}');
    expect(screen).toContain('<DockedTools dock={dock} glass={glass} />');
    // A sticky header on Android measures where it was before it stuck, so menus opened off screen
    expect(screen).not.toContain('stickyHeaderIndices=');
    expect(screen.slice(screen.indexOf('const savedStats ='), screen.indexOf('const savedTools ='))).toContain('<LevelBar');
    expect(screen.slice(screen.indexOf('const savedTools ='))).toContain('styles.filterRow');
  });

  it('shows the picked level on the Filters button with a ✕ to clear it', () => {
    expect(screen).toContain('onClear={selectedLevel ? () => setSelectedLevel(null) : undefined}');
    expect(read('components/Dropdown.tsx')).toContain('onPress={onClear}');
  });

  it('hides card flags while one language is picked', () => {
    expect(screen).toContain('const oneLanguage = selectedLanguages.length === 1;');
    expect(screen).toContain('hideFlag={oneLanguage}');
  });

  it('puts the CEFR level at the far right of a card\'s second line, and never cuts the meaning', () => {
    const card = read('components/WordCard.tsx');
    expect(card).toContain("wordsCefr: { marginLeft: 'auto' }");
    expect(card.slice(card.indexOf('function WordAndIpa'), card.indexOf('function FoldingRow'))).not.toContain('WordLevelPill');
    expect(card).not.toContain('style={styles.wordsMeaning} numberOfLines');
  });
});
