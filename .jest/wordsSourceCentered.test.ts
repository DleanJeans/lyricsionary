import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-514: on phones, the All | Songs | Books | Snippets switch on its own row is centered like the tabs around it
const source = readFileSync(join(__dirname, '../src/screens/WordsScreen.tsx'), 'utf8');

describe("Words' source switch on its own row", () => {
  it('is centered', () => {
    expect(source).toMatch(/sourceRow: \{[^}]*justifyContent: 'center'/);
    expect(source).toContain('<View style={styles.sourceRow}>{sourceSwitch}</View>');
  });
});
