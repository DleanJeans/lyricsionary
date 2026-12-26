import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-422: the search box covered the Songs | Books switch when Word Details narrowed Words
const source = readFileSync(join(__dirname, '../src/screens/WordsScreen.tsx'), 'utf8');

describe('Words search beside the Songs | Books switch', () => {
  it('lets the switch keep its width and the box wrap', () => {
    expect(source).toContain('source && showSearch && styles.titleSideBesideSearch');
    expect(source).toContain('<View style={styles.searchBesideSource}>{searchInput}{openSearchButton}</View>');
  });
});
